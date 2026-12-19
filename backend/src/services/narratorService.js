const supabaseService = require('./supabaseService');
const voicePersonaService = require('./voicePersonaService');
const pageCacheService = require('./pageCacheService');
const llm = require('./llm');
const { voiceSnapshot, snapshotHash, bookNarratorVoice } = require('./audio/segmentAudioService');

const BASE_PREFIX = 'base:';
const BASE_VOICE_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;

/** A book row as clients may see it: the frozen voice holds the persona's prompt and never leaves the server. */
function clientBook(row) {
  if (!row || typeof row !== 'object') return row;
  const { narrator_voice: _frozen, ...rest } = row;
  return rest;
}

function personaCandidate(persona) {
  const snapshot = voiceSnapshot({
    model: llm.ttsModel(),
    baseVoice: persona.base_voice_name,
    instructions: voicePersonaService.buildPrompt(persona),
  });
  return { value: persona.id, name: persona.name, snapshot, hash: snapshotHash(snapshot), isDefault: Boolean(persona.is_default) };
}

function baseCandidate(voiceId) {
  const snapshot = voiceSnapshot({ model: llm.ttsModel(), baseVoice: voiceId, instructions: null });
  return { value: `${BASE_PREFIX}${voiceId}`, name: voiceId, snapshot, hash: snapshotHash(snapshot), isDefault: false };
}

/**
 * The owner's voices a book may be narrated in: their personas, the base voice, and any other base
 * voice the book already has clips in. Each carries its snapshot, hash and seconds voiced for this book.
 */
async function candidates(book, userId) {
  const [personas, clips, { baseVoiceName }] = await Promise.all([
    voicePersonaService.getUserPersonas(userId),
    supabaseService.getBookVoiceClips(book.id),
    pageCacheService.resolveVoice(null, null, userId),
  ]);
  const list = personas.map(personaCandidate);
  const base = baseCandidate(baseVoiceName);
  list.push(base);
  const known = new Set(list.map((c) => c.hash));
  for (const clip of clips) {
    const snap = clip.voice_snapshot;
    if (known.has(clip.voice_hash) || snap?.instructions || !BASE_VOICE_PATTERN.test(snap?.base_voice || '')) continue;
    if (snap.model !== llm.ttsModel()) continue;
    known.add(clip.voice_hash);
    list.push(baseCandidate(snap.base_voice));
  }
  const seconds = new Map(clips.map((clip) => [clip.voice_hash, Number(clip.seconds) || 0]));
  return list.map((c) => ({ ...c, seconds: Math.round(seconds.get(c.hash) || 0) }));
}

/** Most seconds voiced for the book, else the owner's default persona, else the base voice. */
function defaultCandidate(list) {
  const voiced = list.filter((c) => c.seconds > 0).sort((a, b) => b.seconds - a.seconds)[0];
  return voiced || list.find((c) => c.isDefault) || list.find((c) => c.value.startsWith(BASE_PREFIX));
}

/**
 * GET narrator-options: { options: [{value, name, seconds}], selected }.
 * selected = the option matching the book's current narrator, else the default.
 */
async function narratorOptions(book, userId) {
  const list = await candidates(book, userId);
  const current = bookNarratorVoice(book);
  const selected = (current && list.find((c) => c.hash === current.hash)) || defaultCandidate(list);
  return {
    options: list.map(({ value, name, seconds }) => ({ value, name, seconds })),
    selected: selected ? selected.value : null,
  };
}

/**
 * Freeze a voice onto the book. With a value: the owner's persona or a base voice, else a
 * 'INVALID_NARRATOR' error. Without: keep the current narrator, or freeze the default when there is none.
 * @returns {Promise<Object>} the updated book row
 */
async function setNarrator(book, userId, value) {
  let chosen;
  if (value === undefined || value === null || value === '') {
    if (book.narrator_voice) return book;
    chosen = defaultCandidate(await candidates(book, userId));
  } else if (typeof value === 'string' && value.startsWith(BASE_PREFIX)) {
    const voiceId = value.slice(BASE_PREFIX.length);
    if (BASE_VOICE_PATTERN.test(voiceId)) chosen = baseCandidate(voiceId);
  } else if (typeof value === 'string') {
    const persona = (await voicePersonaService.getUserPersonas(userId)).find((p) => p.id === value);
    if (persona) chosen = personaCandidate(persona);
  }
  if (!chosen) {
    const error = new Error('That voice is not one of yours.');
    error.code = 'INVALID_NARRATOR';
    throw error;
  }
  // '' = a narrator without a name; null is reserved for "no narrator"
  return supabaseService.updateBook(book.id, { narrator_voice: chosen.snapshot, narrator_name: chosen.name || '' });
}

/**
 * The narrator to freeze on a public book that has none: the voice with the most ready clips.
 * Named after the owner's persona whose settings produce that voice, else the base voice id, else ''.
 * @param {{voice_hash: string, voice_snapshot: Object, clips: number}[]} clips from getBookVoiceClips
 * @param {Object[]} personas the owner's personas
 * @returns {{snapshot: Object, name: string|null, clips: number}|null}
 */
function backfillChoice(clips, personas) {
  const top = [...clips].sort((a, b) => Number(b.clips) - Number(a.clips))[0];
  if (!top?.voice_snapshot?.model || !top.voice_snapshot.base_voice) return null;
  const { model, base_voice: baseVoice, instructions } = top.voice_snapshot;
  const snapshot = voiceSnapshot({ model, baseVoice, instructions });
  const match = personas.find((persona) => snapshotHash(voiceSnapshot({
    model,
    baseVoice: persona.base_voice_name,
    instructions: voicePersonaService.buildPrompt(persona),
  })) === top.voice_hash);
  return { snapshot, name: (match ? match.name : (instructions ? '' : baseVoice)) || '', clips: Number(top.clips) };
}

module.exports = { backfillChoice, BASE_PREFIX, clientBook, candidates, defaultCandidate, narratorOptions, setNarrator };
