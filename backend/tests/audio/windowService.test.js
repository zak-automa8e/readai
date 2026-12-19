jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
jest.mock('../../src/services/supabaseService', () => require('../helpers/fakeSupabase')());
jest.mock('../../src/services/llm', () => ({ ttsModel: () => 'test/tts', synthesize: jest.fn() }));

const crypto = require('crypto');
const db = require('../../src/services/supabaseService');
const window = require('../../src/services/audio/windowService');
const segmentAudio = require('../../src/services/audio/segmentAudioService');

const sha = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');
const SNAPSHOT = segmentAudio.voiceSnapshot({ model: 'test/tts', baseVoice: 'Sadaltager', instructions: null });
const VOICE = { snapshot: SNAPSHOT, hash: segmentAudio.snapshotHash(SNAPSHOT) };
const USER = 'user-1';
const BOOK = 'book-1';

// A segment row: `pages` are the pages it covers, chars split evenly
function seg(seq, pages, chars = 100, extra = {}) {
  const text = `paragraph ${seq} `.padEnd(chars, 'x');
  const per = Math.floor(chars / pages.length);
  const parts = pages.map((page, i) => ({ page, chars: i === pages.length - 1 ? chars - per * (pages.length - 1) : per }));
  return { id: `seg-${seq}`, seq, start_page: pages[0], end_page: pages[pages.length - 1], parts, text, text_sha256: sha(text), char_count: chars, status: 'final', ...extra };
}

describe('isPageSkipped (O8)', () => {
  const pageTypes = new Map([
    [1, 'cover'], [2, 'title'], [3, 'copyright'], [4, 'dedication'], [5, 'author_note'], [6, 'toc'],
    [7, 'preface'], [8, 'introduction'], [9, 'body'], [10, 'blank'], [11, 'bibliography'], [12, 'index'], [13, 'back_cover'], [14, null],
  ]);
  const skipped = (rules) => [...pageTypes.keys()].filter((page) => window.isPageSkipped(page, { pageTypes, ...rules }));

  it('skips the default types and reads preface, introduction, body, bibliography and untyped pages', () => {
    expect(skipped({})).toEqual([1, 2, 3, 4, 5, 6, 10, 12, 13]);
  });

  it('read_front_matter brings back title, copyright, dedication, author note and toc only', () => {
    expect(skipped({ readFrontMatter: true })).toEqual([1, 10, 12, 13]);
  });

  it('a per-page override wins in both directions over the defaults and read_front_matter', () => {
    const overrides = new Map([[1, false], [2, true], [9, true]]);
    expect(skipped({ readFrontMatter: true, overrides })).toEqual([2, 9, 10, 12, 13]);
  });
});

describe('listen and deliver against the store', () => {
  let extraction;

  beforeEach(() => {
    jest.clearAllMocks();
    // These windows are written for one page ahead; the planner takes any value
    require('../../src/config').audio.pagesAhead = 1;
    db.reset();
    db.addBook({ id: BOOK, user_id: USER, content_sha256: 'sha-1' });
    db.addPages(BOOK, 8);
    extraction = { id: 'ext-1', content_sha256: 'sha-1', status: 'complete', pages_total: 8, finalized_through_page: 8, prompt_version: 2, model: 'm' };
    db.state.extractions.set(extraction.id, extraction);
    db.landPage(extraction, BOOK, 1, { blocks: [], pageType: 'cover' });
    for (let n = 2; n <= 8; n++) db.landPage(extraction, BOOK, n, { blocks: [], pageType: 'body' });
    // p1 cover, then two segments per page on 2..7, one crossing 7→8
    let seq = 1;
    db.state.segments.push({ extraction_id: extraction.id, ...seg(seq++, [1]) });
    for (let page = 2; page <= 7; page++) {
      db.state.segments.push({ extraction_id: extraction.id, ...seg(seq++, [page]) });
      db.state.segments.push({ extraction_id: extraction.id, ...seg(seq++, page === 7 ? [7, 8] : [page]) });
    }
  });

  const listen = (fromSeq = 1, extra = {}) => window.listen({ userId: USER, book: db.state.books.get(BOOK), extraction, fromSeq, voice: VOICE, ...extra });
  const deliver = (seq) => window.deliver({ userId: USER, book: db.state.books.get(BOOK), segment: db.state.segments.find((s) => s.seq === seq), voice: VOICE });
  const ttsJobs = () => db.state.jobs.filter((j) => j.kind === 'tts_segment');
  const makeReady = () => db.state.segmentAudio.forEach((row) => Object.assign(row, { status: 'ready', audio_url: `https://cdn.test/${row.text_sha256}.wav`, duration_seconds: '9.99', audio_format: 'wav' }));

  it('free plan: plans the current page and the next (skipping the cover), returns statuses only and enqueues one job per clip', async () => {
    const result = await listen(1);

    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ voiceKey: VOICE.hash, stopReason: 'window', plan: 'free', limitSeconds: 60, usedSeconds: 0, remainingSeconds: 60, skippedSeqs: [1] });
    expect(result.body.items.map((i) => i.seq)).toEqual([2, 3, 4, 5]); // pages 2 and 3
    expect(result.body.items.every((i) => i.status === 'pending' && !('audioUrl' in i))).toBe(true);
    expect(ttsJobs().map((j) => j.priority)).toEqual([0, 10, 20, 30]);
    expect(db.state.listenUsage).toHaveLength(0); // planning never counts
    expect(db.state.segmentAudio.map((r) => r.requested_by)).toEqual([USER, USER, USER, USER]);
    expect(result.enqueued).toBe(true);
  });

  it('the same request again adds no jobs and no rows; ready clips report ready with their duration', async () => {
    await listen(1);
    makeReady();
    const jobs = db.state.jobs.length;

    const again = await listen(1);

    expect(db.state.jobs).toHaveLength(jobs);
    expect(db.state.segmentAudio).toHaveLength(4);
    expect(again.body.items).toEqual([2, 3, 4, 5].map((seq) => ({ segmentId: `seg-${seq}`, seq, status: 'ready', durationSeconds: 9.99 })));
    expect(again.enqueued).toBe(false);
  });

  it('the last page of the book ends the window; its paragraph cut into page 8 is taken whole', async () => {
    db.subscribe(USER, 'basic');

    const result = await listen(10); // page 6

    expect(result.body.items.map((i) => i.seq)).toEqual([10, 11, 12, 13]); // 13 = pages 7 → 8
    expect(result.body.stopReason).toBe('end');
  });

  it('skips by override and read_front_matter per listener', async () => {
    db.subscribe(USER, 'pro');
    db.state.skipOverrides.push({ user_id: USER, book_id: BOOK, page_number: 1, skip: false }, { user_id: USER, book_id: BOOK, page_number: 3, skip: true });

    // The cover is read by override: page 1 is current, page 2 is next
    expect((await listen(1)).body.items.map((i) => i.seq)).toEqual([1, 2, 3]);

    // Page 3 is skipped by override: the next read page after page 2 is page 4
    const result = await listen(2);
    expect(result.body.items.map((i) => i.seq)).toEqual([2, 3, 6, 7]);
    expect(result.body.skippedSeqs).toEqual([4, 5]);
  });

  it('a clip that is not ready is reported without counting anything', async () => {
    await listen(1);

    const pending = await deliver(2);
    const missing = await deliver(12);

    expect(pending).toEqual({ status: 200, body: { status: 'pending', cached: false, voiceKey: VOICE.hash } });
    expect(missing.body.status).toBe('missing');
    expect(db.state.listenUsage).toHaveLength(0);
  });

  describe('listening follow-up (story 6b)', () => {
    // Page 8 is still being extracted: seq 13 (pages 7 → 8) is open
    const seg13 = () => db.state.segments.find((s) => s.seq === 13);
    const followups = () => db.state.jobs.filter((j) => j.kind === 'listen_followup');
    const ttsSeqs = () => ttsJobs().map((j) => db.state.segments.find((s) => s.id === j.payload.segmentId).seq);

    beforeEach(() => {
      db.subscribe(USER, 'basic');
      Object.assign(extraction, { status: 'running', finalized_through_page: 6 });
      seg13().status = 'open';
    });

    it('a window stopped by an open paragraph queues one follow-up for it, delayed, and repeat requests add none', async () => {
      const result = await listen(10); // page 6 → window pages 6 and 7

      expect(result.body.stopReason).toBe('processing');
      expect(result.body.items.map((i) => i.seq)).toEqual([10, 11, 12]);
      expect(followups()).toHaveLength(1);
      const job = followups()[0];
      expect(job).toMatchObject({ idempotency_key: `followup:${USER}:${VOICE.hash}:ext-1:13`, user_id: USER, book_id: BOOK, extraction_id: 'ext-1', priority: 0 });
      expect(job.payload).toMatchObject({ fromSeq: 10, waitSeq: 13, voiceHash: VOICE.hash, voiceSnapshot: VOICE.snapshot });
      expect(Date.parse(job.run_after)).toBeGreaterThan(Date.now());

      await listen(10);
      expect(followups()).toHaveLength(1);
    });

    it('waits while the paragraph is open, then plans the window and queues its clip once it closes', async () => {
      await listen(10);
      const job = followups()[0];

      expect(await window.runFollowup(job)).toEqual({ requeue: { delayMs: 30000 } });
      expect(ttsSeqs()).toEqual([10, 11, 12]);

      seg13().status = 'final';
      expect(await window.runFollowup(job)).toBeNull();
      expect(ttsSeqs()).toEqual([10, 11, 12, 13]);
      expect(db.state.listenUsage).toHaveLength(0); // never counts
    });

    it('stops when extraction is no longer running or the wait runs out, queuing nothing', async () => {
      await listen(10);
      const job = followups()[0];

      extraction.status = 'partial';
      expect(await window.runFollowup(job)).toBeNull();

      extraction.status = 'running';
      const expired = { ...job, payload: { ...job.payload, waitUntil: new Date(Date.now() - 1000).toISOString() } };
      expect(await window.runFollowup(expired)).toBeNull();
      expect(ttsSeqs()).toEqual([10, 11, 12]);
    });

    it('after a follow-up gave up, the next request queues a new round', async () => {
      await listen(10);
      followups()[0].status = 'done';

      await listen(10);

      expect(followups().map((j) => j.idempotency_key)).toEqual([
        `followup:${USER}:${VOICE.hash}:ext-1:13`,
        `followup:${USER}:${VOICE.hash}:ext-1:13:round1`,
      ]);
    });

    it('waits for the next segment to be built when the stored segments run out', async () => {
      db.state.segments.splice(db.state.segments.indexOf(seg13()), 1);

      const result = await listen(10);

      expect(result.body.stopReason).toBe('processing');
      expect(followups()[0].payload.waitSeq).toBe(13);
    });

    it('a finished extraction queues no follow-up', async () => {
      Object.assign(extraction, { status: 'complete', finalized_through_page: 8 });
      seg13().status = 'final';

      await listen(10);

      expect(followups()).toHaveLength(0);
    });
  });
});
