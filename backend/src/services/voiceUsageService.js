const supabaseService = require('./supabaseService');
const voicePersonaService = require('./voicePersonaService');
const llm = require('./llm');
const { voiceSnapshot, snapshotHash } = require('./audio/segmentAudioService');

/**
 * Pages heard in each of the user's voices, from daily_page_usage (one row per page per voice).
 * A row carries the hash of the voice's settings at listening time, so a voice counts the pages
 * heard with its current settings; editing a voice starts its count again.
 * @param {string} userId
 * @returns {Promise<Record<string, {pages: number, books: number, lastHeardAt: string|null}>>}
 */
async function getVoiceUsage(userId) {
  const [personas, rows] = await Promise.all([
    voicePersonaService.getUserPersonas(userId),
    supabaseService.listVoicePageUsage(userId),
  ]);

  const byHash = new Map();
  for (const row of rows) {
    const entry = byHash.get(row.voice_hash) || { pages: 0, books: new Set(), lastHeardAt: null };
    entry.pages += 1;
    entry.books.add(row.book_id);
    if (row.first_listened_at && (!entry.lastHeardAt || row.first_listened_at > entry.lastHeardAt)) {
      entry.lastHeardAt = row.first_listened_at;
    }
    byHash.set(row.voice_hash, entry);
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
      ? { pages: entry.pages, books: entry.books.size, lastHeardAt: entry.lastHeardAt }
      : { pages: 0, books: 0, lastHeardAt: null };
  }
  return usage;
}

module.exports = { getVoiceUsage };
