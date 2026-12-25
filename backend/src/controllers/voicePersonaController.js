const voicePersonaService = require('../services/voicePersonaService');
const voiceUsageService = require('../services/voiceUsageService');
const llm = require('../services/llm');
const { pcmToWav } = require('../services/llm/audio');
const { truncateForLegacyAudio } = require('../utils/audioUtils');
const supabaseService = require('../services/supabaseService');
const logger = require('../utils/logger');
const config = require('../config/voicePersonaConfig');

// Helper to convert base64/buffer to wav not deeply implemented here 
// since we will likely receive base64 from frontend or handle it differently. 
// For now, let's assume we receive base64 data for the preview audio save.
const { Buffer } = require('buffer');

// GET /api/voice-personas
exports.getPersonas = async (req, res) => {
    try {
        const userId = req.user.id;
        const personas = await voicePersonaService.getUserPersonas(userId);
        res.json({ success: true, data: personas });
    } catch (error) {
        logger.error('Error fetching personas:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch personas' });
    }
};

// GET /api/voice-personas/usage — seconds of new audio heard per voice
exports.getUsage = async (req, res) => {
    try {
        const usage = await voiceUsageService.getVoiceUsage(req.user.id);
        res.json({ success: true, data: usage });
    } catch (error) {
        logger.error('Error fetching voice usage:', error);
        res.status(500).json({ success: false, error: 'VOICE_USAGE_FAILED' });
    }
};

// GET /api/voice-personas/marketplace
exports.getMarketplace = async (req, res) => {
    try {
        const { page, sortBy, search } = req.query;
        const result = await voicePersonaService.getPublicPersonas({
            page: parseInt(page) || 1,
            sortBy: sortBy || 'popular',
            search
        });
        res.json({ success: true, data: result });
    } catch (error) {
        logger.error('Error fetching marketplace:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch marketplace' });
    }
};

// GET /api/voice-personas/templates
exports.getTemplates = async (req, res) => {
    try {
        const templates = await voicePersonaService.getTemplates();
        res.json({ success: true, data: templates });
    } catch (error) {
        logger.error('Error fetching templates:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch templates' });
    }
};

// POST /api/voice-personas/preview
exports.generatePreview = async (req, res) => {
    try {
        const userId = req.user.id;
        const {
            base_voice_name,
            pace,
            tone,
            emotion,
            speaking_style,
            custom_prompt,
            preview_text
        } = req.body;

        // Validate preview text length
        let textToSpeak = preview_text;
        if (textToSpeak && textToSpeak.length > config.preview.maxPreviewTextLength) {
            textToSpeak = textToSpeak.substring(0, config.preview.maxPreviewTextLength);
        }
        if (!textToSpeak) {
            textToSpeak = voicePersonaService.getRandomPreviewText();
        }

        // Build temp persona object
        const tempPersona = {
            base_voice_name: base_voice_name || 'Enceladus',
            pace: pace || 'normal',
            tone: tone || 'neutral',
            emotion: emotion || 'calm',
            speaking_style: speaking_style || 'narrative',
            custom_prompt
        };

        // Build system instruction prompt (style control)
        const systemInstruction = voicePersonaService.buildPrompt(tempPersona);

        // Count the preview before the paid call
        let held;
        try {
            held = await voicePersonaService.reservePreview(userId);
        } catch (error) {
            logger.error('Preview limit check failed; is migration 20261222_01_daily_caps.sql applied?', { error: error.message });
            return res.status(503).json({ success: false, error: 'Previews cannot be checked right now. Please try again later.' });
        }
        if (!held.allowed) {
            return res.status(429).json({
                success: false,
                error: 'Preview limit reached',
                remaining: held.remaining,
                waitSeconds: held.waitSeconds,
                resetAt: held.resetAt
            });
        }

        // Generate audio
        let audio;
        try {
            audio = await llm.synthesize({
                text: truncateForLegacyAudio(textToSpeak),
                baseVoice: tempPersona.base_voice_name,
                styleInstruction: systemInstruction
            });
        } catch (error) {
            await voicePersonaService.releasePreview(userId);
            throw error;
        }

        logger.info(`Preview generation - ${audio.usage.provider} response: sampleRate=${audio.sampleRate}, pcmBytes=${audio.pcm.length}`);

        // The layer returns raw PCM, so the preview always needs a WAV header
        const wavBase64 = pcmToWav(audio).toString('base64');

        res.json({
            success: true,
            data: {
                audio: wavBase64,
                mimeType: 'audio/wav',
                previewText: textToSpeak,
                remaining: held.remaining
            }
        });
    } catch (error) {
        logger.error('Error generating preview:', error);
        res.status(500).json({ success: false, error: 'Failed to generate preview' });
    }
};

// POST /api/voice-personas
exports.createPersona = async (req, res) => {
    try {
        const userId = req.user.id;
        const {
            name,
            description,
            base_voice_name,
            pace,
            tone,
            emotion,
            speaking_style,
            custom_prompt,
            is_default,
            preview_audio,      // Base64 audio data
            preview_text
        } = req.body;

        let previewAudioUrl = null;

        // Save preview audio if provided
        if (preview_audio) {
            // Assuming preview_audio is base64 string
            const buffer = Buffer.from(preview_audio, 'base64');
            const fileName = `persona_${Date.now()}.wav`; // Assuming Wav from Gemini
            const filePath = `preview-audio/${userId}/${fileName}`;
            previewAudioUrl = await supabaseService.saveAudioFile(buffer, filePath);
        }

        const persona = await voicePersonaService.createPersona(userId, {
            name,
            description,
            base_voice_name,
            pace,
            tone,
            emotion,
            speaking_style,
            custom_prompt,
            is_default,
            preview_text
        }, previewAudioUrl);

        res.status(201).json({ success: true, data: persona });
    } catch (error) {
        logger.error('Error creating persona:', error);
        res.status(500).json({ success: false, error: 'Failed to create persona' });
    }
};

// The only columns a user edits: ownership, featuring, publishing and counters are the server's
const EDITABLE_FIELDS = [
    'name', 'description', 'base_voice_name', 'pace', 'tone', 'emotion',
    'speaking_style', 'custom_prompt', 'is_default', 'preview_text'
];

// PUT /api/voice-personas/:id
exports.updatePersona = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const { preview_audio } = req.body;
        const updates = Object.fromEntries(
            EDITABLE_FIELDS.filter((field) => req.body[field] !== undefined).map((field) => [field, req.body[field]])
        );
        // null drops a stored clip that no longer matches the settings
        if (preview_audio === null) updates.preview_audio_url = null;

        let previewAudioUrl = null;

        if (preview_audio) {
            const buffer = Buffer.from(preview_audio, 'base64');
            const fileName = `persona_${Date.now()}.wav`;
            const filePath = `preview-audio/${userId}/${fileName}`;
            previewAudioUrl = await supabaseService.saveAudioFile(buffer, filePath);
        }

        const persona = await voicePersonaService.updatePersona(id, userId, updates, previewAudioUrl);
        res.json({ success: true, data: persona });
    } catch (error) {
        logger.error('Error updating persona:', error);
        res.status(500).json({ success: false, error: 'Failed to update persona' });
    }
};

// DELETE /api/voice-personas/:id
exports.deletePersona = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        await voicePersonaService.deletePersona(id, userId);
        res.json({ success: true, message: 'Persona deleted' });
    } catch (error) {
        logger.error('Error deleting persona:', error);
        res.status(500).json({ success: false, error: 'Failed to delete persona' });
    }
};

// GET /api/voice-personas/config
exports.getConfig = async (req, res) => {
    res.json({
        success: true,
        data: {
            baseVoices: config.baseVoices,
            paceOptions: config.paceOptions,
            toneOptions: config.toneOptions,
            emotionOptions: config.emotionOptions,
            speakingStyleOptions: config.speakingStyleOptions,
            maxPreviewTextLength: config.preview.maxPreviewTextLength,
            maxPreviewsPerDay: config.preview.maxPreviewsPerDay
        }
    });
};
