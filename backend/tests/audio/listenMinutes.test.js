jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
jest.mock('../../src/services/supabaseService', () => require('../helpers/fakeSupabase')());
jest.mock('../../src/services/llm', () => ({ ttsModel: () => 'test/tts', synthesize: jest.fn() }));

// Plans in minutes of new audio per UTC day; already-voiced clips are free (owner 2026-12-16)
const crypto = require('crypto');
const db = require('../../src/services/supabaseService');
const window = require('../../src/services/audio/windowService');
const segmentAudio = require('../../src/services/audio/segmentAudioService');
const planService = require('../../src/services/plans/planService');

const sha = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');
const SNAPSHOT = segmentAudio.voiceSnapshot({ model: 'test/tts', baseVoice: 'Sadaltager', instructions: null });
const VOICE = { snapshot: SNAPSHOT, hash: segmentAudio.snapshotHash(SNAPSHOT) };
const USER = 'user-1';
const OTHER = 'user-2';
const BOOK = 'book-1';
const CLIP_SECONDS = 25;

describe('minutes of new audio', () => {
  let extraction;

  beforeEach(() => {
    jest.clearAllMocks();
    require('../../src/config').audio.pagesAhead = 1;
    db.reset();
    db.addBook({ id: BOOK, user_id: USER, content_sha256: 'sha-1' });
    db.addPages(BOOK, 6);
    extraction = { id: 'ext-1', content_sha256: 'sha-1', status: 'complete', pages_total: 6, finalized_through_page: 6, prompt_version: 2, model: 'm' };
    db.state.extractions.set(extraction.id, extraction);
    // One 100-character segment per page
    for (let page = 1; page <= 6; page++) {
      db.landPage(extraction, BOOK, page, { blocks: [], pageType: 'body' });
      const text = `paragraph ${page} `.padEnd(100, 'x');
      db.state.segments.push({ id: `seg-${page}`, extraction_id: extraction.id, seq: page, role: 'body', start_page: page, end_page: page, parts: [{ page, chars: 100 }], text, text_sha256: sha(text), char_count: 100, status: 'final' });
    }
  });

  const segment = (seq) => db.state.segments.find((s) => s.seq === seq);
  const listen = (fromSeq, extra = {}) => window.listen({ userId: USER, book: db.state.books.get(BOOK), extraction, fromSeq, voice: VOICE, ...extra });
  const deliver = (seq, userId = USER) => window.deliver({ userId, book: db.state.books.get(BOOK), segment: segment(seq), voice: VOICE });
  // A ready clip; `requestedBy` undefined = a row from before requested_by existed
  const clip = (seq, requestedBy) => {
    const row = { id: `clip-${seq}`, text_sha256: segment(seq).text_sha256, voice_snapshot_sha256: VOICE.hash, status: 'ready', audio_url: `https://cdn.test/${seq}.wav`, audio_format: 'wav', duration_seconds: String(CLIP_SECONDS), requested_by: requestedBy ?? null };
    db.state.segmentAudio.push(row);
    return row;
  };

  describe('delivery (record_clip_listen rules)', () => {
    it('counts a clip I requested once; replaying it, today or on a later day, counts nothing', async () => {
      clip(1, USER);

      expect((await deliver(1)).body).toMatchObject({ status: 'ready', counted: true, usedSeconds: CLIP_SECONDS, limitSeconds: 60, remainingSeconds: 35, plan: 'free' });
      expect((await deliver(1)).body).toMatchObject({ counted: false, usedSeconds: CLIP_SECONDS });

      db.state.today = '2999-01-02'; // the next UTC day
      expect((await deliver(1)).body).toMatchObject({ counted: false, usedSeconds: 0, remainingSeconds: 60 });
      expect(db.state.listenUsage).toHaveLength(1);
    });

    it('a clip someone else requested, or an old one with no requester, is free', async () => {
      clip(1, OTHER);
      clip(2, undefined);

      expect((await deliver(1)).body).toMatchObject({ status: 'ready', counted: false, usedSeconds: 0 });
      expect((await deliver(2)).body).toMatchObject({ status: 'ready', counted: false, usedSeconds: 0 });
      expect((await deliver(2)).body).toMatchObject({ counted: false, remainingSeconds: 60 });
    });

    it('a free clip is recorded once, uncharged, with its book, and does not reduce the seconds left', async () => {
      clip(1, OTHER);
      clip(2, USER);

      await deliver(1);
      await deliver(1);
      expect(db.state.listenUsage).toEqual([expect.objectContaining({ user_id: USER, segment_audio_id: 'clip-1', book_id: BOOK, seconds: CLIP_SECONDS, charged: false })]);
      expect((await planService.getPlanUsage(USER))).toMatchObject({ usedSeconds: 0, remainingSeconds: 60 });

      expect((await deliver(2)).body).toMatchObject({ counted: true, usedSeconds: CLIP_SECONDS });
      expect((await planService.getPlanUsage(USER))).toMatchObject({ usedSeconds: CLIP_SECONDS, remainingSeconds: 35 });
      expect(db.state.listenUsage.map((u) => u.charged)).toEqual([false, true]);
    });

    it('two listeners on one clip: the requester pays, the other hears it free', async () => {
      clip(1, USER);

      expect((await deliver(1, OTHER)).body).toMatchObject({ counted: false, usedSeconds: 0 });
      expect((await deliver(1, USER)).body).toMatchObject({ counted: true, usedSeconds: CLIP_SECONDS });
    });

    it('one clip may run over; the next new clip is a 402 with the seconds and the reset time, and no URL', async () => {
      [1, 2, 3, 4].forEach((seq) => clip(seq, USER));

      expect((await deliver(1)).body.usedSeconds).toBe(25);
      expect((await deliver(2)).body.usedSeconds).toBe(50);
      const over = await deliver(3); // 10 s left, 25 s clip
      expect(over.status).toBe(200);
      expect(over.body).toMatchObject({ counted: true, usedSeconds: 75, remainingSeconds: 0 });

      const refused = await deliver(4);
      expect(refused.status).toBe(402);
      expect(refused.body).toEqual({
        error: 'DAILY_LIMIT_REACHED',
        message: expect.any(String),
        usedSeconds: 75,
        limitSeconds: 60,
        remainingSeconds: 0,
        plan: 'free',
        resetsAt: planService.nextResetUtc().toISOString(),
      });
      expect(refused.body.audioUrl).toBeUndefined();
      expect(db.state.listenUsage).toHaveLength(3);
    });

    it('at zero minutes left, already-voiced and already-heard clips are still delivered', async () => {
      [1, 2, 3].forEach((seq) => clip(seq, USER));
      clip(4, OTHER);
      for (const seq of [1, 2, 3]) await deliver(seq);

      expect((await deliver(4)).body).toMatchObject({ status: 'ready', counted: false, remainingSeconds: 0 });
      expect((await deliver(2)).status).toBe(200);
    });

    it('a clip that is not ready is reported without counting anything', async () => {
      expect((await deliver(1)).body).toMatchObject({ status: 'missing' });
      expect(db.recordClipListen).not.toHaveBeenCalled();
    });
  });

  describe('planning gate', () => {
    it('stamps requested_by on the clips it queues and never overwrites an existing row', async () => {
      const existing = clip(2, OTHER);
      existing.status = 'pending';

      await listen(1, { pagesAhead: 2 });

      expect(db.state.segmentAudio.map((r) => [r.id === 'clip-2' ? 2 : r.text_sha256 === segment(1).text_sha256 ? 1 : 3, r.requested_by]).sort()).toEqual([[1, USER], [2, OTHER], [3, USER]]);
    });

    it('clips already ready in the voice use none of the allowance', async () => {
      // 60 s left, all of the window cached: nothing to prepare, nothing counted
      [1, 2, 3, 4].forEach((seq) => clip(seq, OTHER));
      db.state.listenUsage.push({ user_id: USER, segment_audio_id: 'earlier', seconds: 60, charged: true, usage_date: db.state.today });

      const result = await listen(1, { pagesAhead: 3 });

      expect(result.status).toBe(200);
      expect(result.body).toMatchObject({ remainingSeconds: 0, stopReason: 'window' });
      expect(result.body.items.map((i) => [i.seq, i.status])).toEqual([[1, 'ready'], [2, 'ready'], [3, 'ready'], [4, 'ready']]);
      expect(result.enqueued).toBe(false);
    });

    it('new clips are planned until the allowance is spent; the clip that crosses it is the last', async () => {
      // 5 s left, ~10 s per estimated clip: the first new clip runs over, the second is not planned
      db.state.listenUsage.push({ user_id: USER, segment_audio_id: 'earlier', seconds: 55, charged: true, usage_date: db.state.today });

      const result = await listen(1, { pagesAhead: 3 });

      expect(result.status).toBe(200);
      expect(result.body.items.map((i) => i.seq)).toEqual([1]);
      expect(result.body.stopReason).toBe('allowance');
      expect(db.state.jobs.filter((j) => j.kind === 'tts_segment')).toHaveLength(1);
    });

    it('with no time left /listen is a 402 listing the cached clips and prepares nothing', async () => {
      clip(2, OTHER);
      db.state.listenUsage.push({ user_id: USER, segment_audio_id: 'earlier', seconds: 60, charged: true, usage_date: db.state.today });

      const blocked = await listen(1, { pagesAhead: 3 });

      expect(blocked.status).toBe(402);
      expect(blocked.body).toMatchObject({ error: 'DAILY_LIMIT_REACHED', usedSeconds: 60, limitSeconds: 60, remainingSeconds: 0, plan: 'free', voiceKey: VOICE.hash });
      expect(blocked.body.items).toEqual([{ segmentId: 'seg-2', seq: 2, status: 'ready', durationSeconds: CLIP_SECONDS }]);
      expect(blocked.body.resetsAt).toEqual(expect.any(String));
      expect(db.state.jobs).toHaveLength(0);
      expect(blocked.enqueued).toBe(false);
    });

    it('a plan raised in the plans table applies on the next request', async () => {
      db.state.listenUsage.push({ user_id: USER, segment_audio_id: 'earlier', seconds: 60, charged: true, usage_date: db.state.today });
      expect((await listen(1)).status).toBe(402);

      db.state.plans.get('free').daily_minutes += 1;

      const result = await listen(1);
      expect(result.status).toBe(200);
      expect(result.body).toMatchObject({ limitSeconds: 120, remainingSeconds: 60 });
    });
  });

  describe('planService.getPlanUsage', () => {
    it('no subscription, a canceled one or an ended one means the free plan; an active one gives its plan', async () => {
      const free = db.state.plans.get('free');
      expect(await planService.getPlanUsage(USER)).toMatchObject({ plan: 'free', limitSeconds: free.daily_minutes * 60 });
      db.subscribe(USER, 'pro', { status: 'canceled' });
      expect((await planService.getPlanUsage(USER)).plan).toBe('free');
      db.subscribe(USER, 'pro', { ends_at: '2020-01-01T00:00:00Z' });
      expect((await planService.getPlanUsage(USER)).plan).toBe('free');
      db.subscribe(USER, 'pro', { ends_at: '2999-01-01T00:00:00Z' });
      const pro = db.state.plans.get('pro');
      expect(await planService.getPlanUsage(USER)).toMatchObject({ plan: 'pro', name: 'Pro', limitSeconds: pro.daily_minutes * 60, usedSeconds: 0, remainingSeconds: pro.daily_minutes * 60 });
    });

    it('sums the seconds counted on the given UTC day only, and starts over at the next midnight', async () => {
      const day = '2026-12-16';
      db.state.listenUsage.push(
        { user_id: USER, segment_audio_id: 'a', seconds: 20.5, charged: true, usage_date: day },
        { user_id: USER, segment_audio_id: 'b', seconds: 30, charged: true, usage_date: day },
        { user_id: USER, segment_audio_id: 'c', seconds: 99, charged: true, usage_date: '2026-12-15' },
        { user_id: OTHER, segment_audio_id: 'd', seconds: 99, charged: true, usage_date: day },
      );

      const before = await planService.getPlanUsage(USER, { now: new Date('2026-12-16T23:59:59Z') });
      expect(before).toMatchObject({ usedSeconds: 50.5, remainingSeconds: 9.5 });
      expect(planService.nextResetUtc(new Date('2026-12-16T23:59:59Z')).toISOString()).toBe('2026-12-17T00:00:00.000Z');

      const after = await planService.getPlanUsage(USER, { now: new Date('2026-12-17T00:00:00Z') });
      expect(after).toMatchObject({ usedSeconds: 0, remainingSeconds: 60 });
    });

    it('never reports negative time after an overrun', async () => {
      db.state.listenUsage.push({ user_id: USER, segment_audio_id: 'a', seconds: 75, charged: true, usage_date: db.state.today });
      expect(await planService.getPlanUsage(USER)).toMatchObject({ usedSeconds: 75, remainingSeconds: 0 });
    });
  });
});
