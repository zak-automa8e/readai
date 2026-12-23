const supabaseService = require('./supabaseService');
const voicePersonaService = require('./voicePersonaService');
const llm = require('./llm');
const { voiceSnapshot, snapshotHash } = require('./audio/segmentAudioService');

/**
 * Seconds heard in each of the user's voices, from listen_usage (one row per clip the user heard,
 * charged or free) joined to the clip's voice hash. A voice counts the clips made with its current
 * settings; editing a voice starts its count again. Free already-voiced clips count too.
 * @param {string} userId
 * @returns {Promise<Record<string, {seconds: number, clips: number, books: number, lastHeardAt: string|null}>>}
 */
async function getVoiceUsage(userId) {
  const [personas, rows] = await Promise.all([
    voicePersonaService.getUserPersonas(userId),
    supabaseService.listVoiceListenUsage(userId),
  ]);

  const byHash = new Map();
  for (const row of rows) {
    const hash = row.segment_audio?.voice_snapshot_sha256;
    if (!hash) continue;
    const entry = byHash.get(hash) || { seconds: 0, clips: 0, books: new Set(), lastHeardAt: null };
    entry.seconds += Number(row.seconds);
    entry.clips += 1;
    if (row.book_id) entry.books.add(row.book_id);
    if (row.first_heard_at && (!entry.lastHeardAt || row.first_heard_at > entry.lastHeardAt)) {
      entry.lastHeardAt = row.first_heard_at;
    }
    byHash.set(hash, entry);
  }

  const usage = {};
  for (const persona of personas) {
    const hash = snapshotHash(voiceSnapshot({
      model: llm.ttsModel(),
      baseVoice: persona.base_voice_name,
      instructions: voicePersonaService.buildPrompt(persona),
    }));
    const entry = byHash.get(hash);
    usage[persona.id] = entry
      ? { seconds: Math.round(entry.seconds), clips: entry.clips, books: entry.books.size, lastHeardAt: entry.lastHeardAt }
      : { seconds: 0, clips: 0, books: 0, lastHeardAt: null };
  }
  return usage;
}

module.exports = { getVoiceUsage };
