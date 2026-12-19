jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
jest.mock('../../src/services/supabaseService', () => require('../helpers/fakeSupabase')());
jest.mock('../../src/services/llm', () => ({ ttsModel: jest.fn(() => 'test/tts'), synthesize: jest.fn() }));

const db = require('../../src/services/supabaseService');
const voicePersonaService = require('../../src/services/voicePersonaService');
const service = require('../../src/services/audio/segmentAudioService');
const narrator = require('../../src/services/narratorService');

const CALM = { id: 'p-calm', user_id: 'owner', name: 'Calm', base_voice_name: 'Zephyr', tone: 'calm' };
const BRIGHT = { id: 'p-bright', user_id: 'owner', name: 'Bright', base_voice_name: 'Puck', tone: 'happy', is_default: true };
const snapshotOf = (persona) => service.voiceSnapshot({ model: 'test/tts', baseVoice: persona.base_voice_name, instructions: voicePersonaService.buildPrompt(persona) });
const clip = (snapshot, clips, seconds) => ({ voice_hash: service.snapshotHash(snapshot), voice_snapshot: snapshot, clips, seconds });
const ALGIEBA = service.voiceSnapshot({ model: 'test/tts', baseVoice: 'Algieba', instructions: null });
const FROZEN = { model: 'old/tts', base_voice: 'Algieba', instructions: 'Speak slowly.' };

beforeEach(() => {
  jest.clearAllMocks();
  db.reset();
  db.getBookVoiceClips = jest.fn(async () => []);
  jest.spyOn(voicePersonaService, 'getUserPersonas').mockResolvedValue([CALM, BRIGHT]);
  jest.spyOn(voicePersonaService, 'getAccessiblePersona').mockResolvedValue(null);
});

describe('resolveListenerVoice with a book narrator', () => {
  it('returns the frozen snapshot and its hash, with its own model', async () => {
    const voice = await service.resolveListenerVoice('reader', { voicePersonaId: 'book-narrator' }, { narrator_voice: FROZEN });

    expect(voice.snapshot).toEqual(FROZEN);
    expect(voice.hash).toBe(service.snapshotHash(FROZEN));
    expect(voicePersonaService.getAccessiblePersona).not.toHaveBeenCalled();
  });

  it('falls through to the usual rules when the book has no narrator', async () => {
    const voice = await service.resolveListenerVoice('reader', { voicePersonaId: 'book-narrator', voicePersona: 'Puck' }, { narrator_voice: null });
    expect(voice.snapshot).toEqual({ model: 'test/tts', base_voice: 'Puck', instructions: null });
    expect((await service.resolveListenerVoice('reader', { voicePersonaId: 'book-narrator' })).snapshot.base_voice).toBe('Sadaltager');
  });

  it('ignores the narrator when the request does not ask for it', async () => {
    const voice = await service.resolveListenerVoice('reader', { voicePersona: 'Puck' }, { narrator_voice: FROZEN });
    expect(voice.snapshot.base_voice).toBe('Puck');
  });
});

describe('narrator options and the default', () => {
  const book = { id: 'book-1', user_id: 'owner', narrator_voice: null };

  it('defaults to the voice with the most seconds voiced for the book', async () => {
    db.getBookVoiceClips.mockResolvedValue([clip(snapshotOf(CALM), 3, 40), clip(snapshotOf(BRIGHT), 9, 300)]);

    const result = await narrator.narratorOptions(book, 'owner');

    expect(result.selected).toBe('p-bright');
    expect(result.options).toEqual(expect.arrayContaining([
      { value: 'p-calm', name: 'Calm', seconds: 40 },
      { value: 'p-bright', name: 'Bright', seconds: 300 },
      { value: 'base:Sadaltager', name: 'Sadaltager', seconds: 0 },
    ]));
  });

  it('lists a base voice the book is already voiced in', async () => {
    db.getBookVoiceClips.mockResolvedValue([clip(ALGIEBA, 20, 600)]);

    const result = await narrator.narratorOptions(book, 'owner');

    expect(result.options).toContainEqual({ value: 'base:Algieba', name: 'Algieba', seconds: 600 });
    expect(result.selected).toBe('base:Algieba');
  });

  it('with nothing voiced yet, defaults to the owner default persona, else the base voice', async () => {
    expect((await narrator.narratorOptions(book, 'owner')).selected).toBe('p-bright');
    voicePersonaService.getUserPersonas.mockResolvedValue([CALM]);
    expect((await narrator.narratorOptions(book, 'owner')).selected).toBe('base:Sadaltager');
  });

  it('selects the current narrator when its snapshot matches an option', async () => {
    db.getBookVoiceClips.mockResolvedValue([clip(snapshotOf(BRIGHT), 9, 300)]);
    const result = await narrator.narratorOptions({ ...book, narrator_voice: snapshotOf(CALM) }, 'owner');
    expect(result.selected).toBe('p-calm');
  });
});

describe('setNarrator', () => {
  beforeEach(() => db.addBook({ id: 'book-1', user_id: 'owner' }));
  const book = () => db.state.books.get('book-1');

  it('freezes the owner persona snapshot and name', async () => {
    await narrator.setNarrator(book(), 'owner', 'p-calm');
    expect(book()).toMatchObject({ narrator_voice: snapshotOf(CALM), narrator_name: 'Calm' });
  });

  it('freezes a base voice', async () => {
    await narrator.setNarrator(book(), 'owner', 'base:Algieba');
    expect(book()).toMatchObject({ narrator_voice: ALGIEBA, narrator_name: 'Algieba' });
  });

  it('refuses a persona that is not the owner\'s and a malformed base voice', async () => {
    await expect(narrator.setNarrator(book(), 'owner', 'p-other')).rejects.toMatchObject({ code: 'INVALID_NARRATOR' });
    await expect(narrator.setNarrator(book(), 'owner', 'base:../x')).rejects.toMatchObject({ code: 'INVALID_NARRATOR' });
    expect(book().narrator_voice).toBeUndefined();
  });

  it('without a value keeps an existing narrator, else sets the default', async () => {
    await narrator.setNarrator(book(), 'owner');
    expect(book().narrator_name).toBe('Bright');

    await narrator.setNarrator(book(), 'owner', 'p-calm');
    await narrator.setNarrator(book(), 'owner');
    expect(book().narrator_name).toBe('Calm');
  });
});

describe('backfillChoice', () => {
  it('picks the voice with the most clips and names it after the matching persona', () => {
    const choice = narrator.backfillChoice([clip(snapshotOf(CALM), 3, 40), clip(snapshotOf(BRIGHT), 9, 300)], [CALM, BRIGHT]);
    expect(choice).toMatchObject({ snapshot: snapshotOf(BRIGHT), name: 'Bright', clips: 9 });
  });

  it('names a plain base voice by its id (the sample book comes out as Algieba)', () => {
    expect(narrator.backfillChoice([clip(ALGIEBA, 40, 900)], [CALM, BRIGHT])).toMatchObject({ snapshot: ALGIEBA, name: 'Algieba' });
  });

  it('leaves the name null for a custom style no persona matches, and skips books with no clips', () => {
    const styled = service.voiceSnapshot({ model: 'test/tts', baseVoice: 'Zephyr', instructions: 'Speak like a pirate.' });
    expect(narrator.backfillChoice([clip(styled, 5, 50)], [CALM])).toMatchObject({ name: '' });
    expect(narrator.backfillChoice([], [CALM])).toBeNull();
  });
});
