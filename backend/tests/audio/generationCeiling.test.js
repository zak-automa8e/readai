jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
jest.mock('../../src/services/supabaseService', () => require('../helpers/fakeSupabase')());
jest.mock('../../src/services/llm', () => ({ ttsModel: () => 'test/tts', synthesize: jest.fn() }));

// A hidden ceiling on newly generated audio: 2x the plan's daily minutes, held when a clip is queued
const crypto = require('crypto');
const db = require('../../src/services/supabaseService');
const llm = require('../../src/services/llm');
const config = require('../../src/config');
const window = require('../../src/services/audio/windowService');
const segmentAudio = require('../../src/services/audio/segmentAudioService');
const ttsSegment = require('../../src/services/jobs/handlers/ttsSegment');

const sha = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');
const SNAPSHOT = segmentAudio.voiceSnapshot({ model: 'test/tts', baseVoice: 'Sadaltager', instructions: null });
const VOICE = { snapshot: SNAPSHOT, hash: segmentAudio.snapshotHash(SNAPSHOT) };
const USER = 'user-1';
const BOOK = 'book-1';
const CHARS = 500; // about 50 s a clip: a window holds 2 (60 s a day in the fake), the 120 s ceiling 3

let extraction;

beforeEach(() => {
  jest.clearAllMocks();
  config.audio.pagesAhead = 2;
  config.audio.format = 'wav';
  db.reset();
  db.addBook({ id: BOOK, user_id: USER, content_sha256: 'sha-1' });
  db.addPages(BOOK, 20);
  extraction = { id: 'ext-1', content_sha256: 'sha-1', status: 'complete', pages_total: 20, finalized_through_page: 20, prompt_version: 2, model: 'm' };
  db.state.extractions.set(extraction.id, extraction);
  for (let page = 1; page <= 20; page++) {
    db.landPage(extraction, BOOK, page, { blocks: [], pageType: 'body' });
    const text = `paragraph ${page} `.padEnd(CHARS, 'x');
    db.state.segments.push({ id: `seg-${page}`, extraction_id: extraction.id, seq: page, role: 'body', start_page: page, end_page: page, parts: [{ page, chars: CHARS }], text, text_sha256: sha(text), char_count: CHARS, status: 'final' });
  }
  llm.synthesize.mockResolvedValue({ pcm: Buffer.alloc(48000 * 10), sampleRate: 24000, channels: 1, bitsPerSample: 16, usage: {} });
});

const listen = (fromSeq) => window.listen({ userId: USER, book: db.state.books.get(BOOK), extraction, fromSeq, voice: VOICE });
const ttsJobs = () => db.state.jobs.filter((job) => job.kind === 'tts_segment');
const heldSeconds = () => db.state.generationUsage.reduce((sum, u) => sum + u.seconds, 0);

it('holds the ceiling across positions, then answers with the daily limit', async () => {
  expect((await listen(1)).status).toBe(200);
  expect((await listen(5)).body.items).toHaveLength(1);
  const later = await listen(10);

  expect(later.status).toBe(402);
  expect(later.body.error).toBe('DAILY_LIMIT_REACHED');
  expect(ttsJobs()).toHaveLength(3);
  expect(db.state.segmentAudio).toHaveLength(3);
});

it('holds the ceiling for parallel requests', async () => {
  await Promise.all([1, 5, 9, 13, 17].map(listen));

  expect(ttsJobs()).toHaveLength(3);
  expect(heldSeconds()).toBeLessThan(120 + 50);
});

it('charges no listening minutes for queueing and nothing twice for the same clips', async () => {
  await listen(1);
  const before = heldSeconds();
  await listen(1);

  expect(heldSeconds()).toBe(before);
  expect(db.state.listenUsage).toHaveLength(0);
});

it('plays existing clips for free at the ceiling', async () => {
  await listen(5);
  await listen(1);
  db.state.segmentAudio.push({ id: 'ready', text_sha256: sha(db.state.segments[9].text), voice_snapshot_sha256: VOICE.hash, status: 'ready', audio_url: 'https://cdn.test/a.wav', duration_seconds: '50' });

  const res = await listen(10);

  expect(res.status).toBe(200);
  expect(res.body.items.map((i) => i.status)).toEqual(['ready']);
  expect(res.body.stopReason).toBe('allowance');
});

it('settles to the real length, and releases when the job gives up', async () => {
  await listen(1);
  const [first, second] = ttsJobs();

  await ttsSegment.run(first);
  await ttsSegment.onFailed(second, new Error('model down'));

  expect(db.state.generationUsage.map((u) => [u.settled, Math.round(u.seconds)])).toEqual([[true, 10]]);
});

it('stops re-queueing a clip that failed twice today', async () => {
  for (let round = 0; round < 3; round++) {
    await listen(1);
    for (const job of ttsJobs().filter((j) => j.status === 'queued')) {
      job.status = 'failed';
      await ttsSegment.onFailed(job, new Error('model down'));
    }
  }

  expect(ttsJobs()).toHaveLength(4); // 2 clips, 2 rounds each
});

it('queues nothing when the ceiling cannot be checked', async () => {
  db.reserveGenerationSeconds.mockRejectedValueOnce(new Error('function does not exist'));

  expect((await listen(1)).status).toBe(503);
  expect(ttsJobs()).toHaveLength(0);
});

it('a follow-up job is held to the same ceiling', async () => {
  await listen(1);
  await window.runFollowup({ user_id: USER, book_id: BOOK, extraction_id: extraction.id, payload: { fromSeq: 10, waitSeq: 10, voiceHash: VOICE.hash, voiceSnapshot: SNAPSHOT } });

  expect(ttsJobs()).toHaveLength(3);
});
