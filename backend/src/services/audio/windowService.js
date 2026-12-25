const config = require('../../config');
const logger = require('../../utils/logger');
const supabaseService = require('../supabaseService');
const planService = require('../plans/planService');
const segmentAudio = require('./segmentAudioService');
const listenerSettings = require('./listenerSettings');
const { DEFAULT_SKIPPED_TYPES, FRONT_MATTER_TYPES } = require('../extraction/pageTypes');

/**
 * The listening window (spec §5.3, O8, O12, O13): the rest of the current page plus the next
 * `pagesAhead` read pages, never past today's allowance of new audio. Clips already in the cache for
 * the voice cost nothing. Planning prepares audio (enqueues tts_segment jobs) but never counts
 * seconds and never hands out a URL; counting happens when GET /segments/:id/audio delivers a clip.
 */

const SEGMENT_BATCH = 100;
const MAX_SCAN = 2000; // segments looked at per plan (a long run of skipped pages ends here)
const MAX_SKIPPED_RUN = 2000; // pages passed over while looking for the next read page

/**
 * Whether a page is skipped for this listener: an override wins, then read_front_matter, then the
 * page type default. A page with no type (older prompt) is read.
 * @param {number} page
 * @param {{pageTypes: Map<number, string|null>, readFrontMatter: boolean, overrides: Map<number, boolean>}} rules
 */
function isPageSkipped(page, { pageTypes, readFrontMatter = false, overrides = new Map() }) {
  if (overrides.has(page)) return overrides.get(page) === true;
  const type = pageTypes.get(page);
  if (!type || !DEFAULT_SKIPPED_TYPES.has(type)) return false;
  return !(readFrontMatter && FRONT_MATTER_TYPES.has(type));
}

function estimateSeconds(segment) {
  return segment.char_count * config.audio.secondsPerChar;
}

/**
 * The last page the window reaches: `pagesAhead` read pages after `page`, passing over skipped ones.
 * @param {number} page the current page
 * @param {number} pagesAhead
 * @param {(page: number) => boolean} isSkipped
 */
function lastWindowPage(page, pagesAhead, isSkipped) {
  let last = page;
  for (let i = 0; i < pagesAhead; i++) {
    last += 1;
    for (let passed = 0; isSkipped(last) && passed < MAX_SKIPPED_RUN; passed++) last += 1;
  }
  return last;
}

/**
 * Walk segments in seq order and pick the window. Pure: the caller supplies the segments.
 *   - the current page is the start page of the first segment that is read;
 *   - a segment that starts after the last window page ends the walk; one that starts on it is
 *     taken whole, so a paragraph cut by the next page break is voiced in one clip;
 *   - an 'open' or 'head' segment ends the walk (its text can still change; never synthesised);
 *   - a page with no text yet between two segments ends the walk (text arrives a few pages at a time);
 *   - a segment whose start page is skipped is passed over (listed in skippedSeqs);
 *   - a new clip (text_sha256 not in `cached`) is refused once no seconds are left, so the clip that
 *     takes the allowance below zero is still planned (one clip may run over); cached clips are free.
 * @param {Object[]} segments rows in seq order (seq, start_page, end_page, parts, char_count, status)
 * @param {{isSkipped: (page: number) => boolean, cached: Set<string>, remainingSeconds: number, pagesAhead: number, hasText?: (page: number) => boolean}} options
 *   cached = text hashes with a ready clip in the listener's voice
 * @returns {{items: {segment: Object, offsetSeconds: number, estimatedSeconds: number, isNew: boolean}[], skippedSeqs: number[], estimatedSeconds: number, newSeconds: number, stopReason: 'window'|'allowance'|'processing'|null, waitSeq?: number}}
 *   stopReason null = the segments ran out; waitSeq = the open or head segment a 'processing' stop waits for
 */
function planWindow(segments, { isSkipped, cached, remainingSeconds, pagesAhead, hasText = () => true }) {
  const items = [];
  const skippedSeqs = [];
  const planned = new Set();
  let total = 0;
  let newSeconds = 0;
  let lastPage = null;
  let previous = null;
  const stop = (stopReason, waitSeq) => ({ items, skippedSeqs, estimatedSeconds: total, newSeconds, stopReason, ...(waitSeq === undefined ? {} : { waitSeq }) });

  for (const segment of segments) {
    if (lastPage !== null && segment.start_page > lastPage) return stop('window');
    if (previous) {
      for (let page = previous.end_page + 1; page < segment.start_page; page++) {
        if (!hasText(page)) return stop('processing');
      }
    }
    previous = segment;
    if (lastPage === null && !isSkipped(segment.start_page)) lastPage = lastWindowPage(segment.start_page, pagesAhead, isSkipped);
    if (segment.status === 'open' || segment.status === 'head') return stop('processing', segment.seq);
    if (isSkipped(segment.start_page)) {
      skippedSeqs.push(segment.seq);
      continue;
    }
    const isNew = !cached.has(segment.text_sha256) && !planned.has(segment.text_sha256);
    if (isNew && remainingSeconds - newSeconds <= 0) return stop('allowance');
    const seconds = estimateSeconds(segment);
    if (isNew) {
      planned.add(segment.text_sha256);
      newSeconds += seconds;
    }
    items.push({ segment, offsetSeconds: total, estimatedSeconds: seconds, isNew });
    total += seconds;
  }
  return stop(null);
}

async function skipRules(userId, bookId, extractionId) {
  const [pageTypes, overrides, userBook] = await Promise.all([
    supabaseService.getPageTypes(extractionId),
    supabaseService.getPageSkipOverrides(userId, bookId),
    supabaseService.getUserBook(userId, bookId),
  ]);
  return { pageTypes, overrides, readFrontMatter: Boolean(userBook?.read_front_matter) };
}

/**
 * Plan over the stored segments from fromSeq, reading them in batches until the plan stops.
 * `options.cached` is filled with the ready clips of each batch before it is planned.
 */
async function planFromStore(extraction, fromSeq, options, voiceHash) {
  const segments = [];
  let plan = null;
  for (let next = fromSeq; segments.length < MAX_SCAN;) {
    const batch = await supabaseService.getSegmentsFromSeq(extraction.id, next, SEGMENT_BATCH);
    const rows = await segmentAudio.lookup(voiceHash, batch.map((s) => s.text_sha256));
    for (const [hash, row] of rows) if (row.status === 'ready') options.cached.add(hash);
    segments.push(...batch);
    plan = planWindow(segments, options);
    if (plan.stopReason || batch.length < SEGMENT_BATCH) break;
    next = batch[batch.length - 1].seq + 1;
  }
  if (!plan.stopReason) {
    // Out of segments: the end of the book, text still being extracted, or the scan cap
    if (segments.length >= MAX_SCAN) plan.stopReason = 'scan_limit';
    else plan.stopReason = extraction.status === 'complete' ? 'end' : 'processing';
    // Still being extracted: the window waits for the next segment to be built
    if (plan.stopReason === 'processing') plan.waitSeq = segments.length ? segments[segments.length - 1].seq + 1 : fromSeq;
  }
  return plan;
}

// ---------------------------------------------------------------- follow-up (listen_followup jobs)
//   followup:<user>:<voice hash>:<extraction>:<waitSeq>            the first wait
//   followup:<user>:<voice hash>:<extraction>:<waitSeq>:round<n>   round n, after the previous one gave up

const ACTIVE_JOB = new Set(['queued', 'running']);

function followupRound(key) {
  const match = /:round(\d+)$/.exec(key);
  return match ? parseInt(match[1], 10) : 0;
}

/**
 * Queue one listen_followup job for a window that stopped at a segment still being extracted.
 * One active job per listener, voice and segment; a later round only after the previous gave up.
 * @returns {Promise<boolean>} whether a job was queued
 */
async function queueFollowup({ userId, bookId, extraction, fromSeq, voice, waitSeq }) {
  const base = `followup:${userId}:${voice.hash}:${extraction.id}:${waitSeq}`;
  const jobs = [...await supabaseService.getJobsByKeys([base]), ...await supabaseService.getJobsByKeyPrefix(`${base}:round`)];
  if (jobs.some((j) => ACTIVE_JOB.has(j.status))) return false;
  const key = jobs.length ? `${base}:round${Math.max(0, ...jobs.map((j) => followupRound(j.idempotency_key))) + 1}` : base;
  const now = Date.now();
  const inserted = await supabaseService.enqueueJobs([{
    kind: 'listen_followup',
    book_id: bookId,
    user_id: userId,
    extraction_id: extraction.id,
    payload: {
      fromSeq,
      waitSeq,
      voiceHash: voice.hash,
      voiceSnapshot: voice.snapshot,
      waitUntil: new Date(now + config.audio.followupMaxWaitMs).toISOString(),
    },
    idempotency_key: key,
    priority: 0,
    // Extraction wakes it when it closes segments; until then it checks back on the poll interval
    run_after: new Date(now + config.audio.followupPollMs).toISOString(),
  }]);
  if (inserted.length) logger.info('Listening follow-up queued', { userId, bookId, extractionId: extraction.id, fromSeq, waitSeq, key });
  return inserted.length > 0;
}

/**
 * listen_followup handler: once segment waitSeq is final (or merged away by a rebuild), plan the
 * window again as a listen request would (and queue its clips). Gives up when extraction stops or
 * the wait runs out.
 * @returns {Promise<null|{requeue: {delayMs: number}}>}
 */
async function runFollowup(job) {
  const { fromSeq, waitSeq, voiceHash, voiceSnapshot, waitUntil } = job.payload || {};
  const label = { jobId: job.id, extractionId: job.extraction_id, fromSeq, waitSeq };
  const extraction = await supabaseService.getExtractionById(job.extraction_id);
  if (!extraction) return null;

  const [segment] = await supabaseService.getSegmentsFromSeq(extraction.id, waitSeq, 1);
  // Settled: the awaited segment is final, or gone (a rebuild merged it) and a later one exists
  if (segment && (segment.seq !== waitSeq || segment.status === 'final')) {
    const result = await listen({
      userId: job.user_id,
      book: { id: job.book_id },
      extraction,
      fromSeq,
      voice: { snapshot: voiceSnapshot, hash: voiceHash },
    });
    logger.info('Listening follow-up planned', { ...label, status: result.status, enqueued: result.enqueued });
    return null;
  }
  if (extraction.status !== 'running') {
    logger.info('Listening follow-up stopped: extraction is not running', { ...label, status: extraction.status });
    return null;
  }
  if (Date.now() >= Date.parse(waitUntil)) {
    logger.warn('Listening follow-up gave up waiting', label);
    return null;
  }
  return { requeue: { delayMs: config.audio.followupPollMs } };
}

function toItem(segment, row) {
  const item = { segmentId: segment.id, seq: segment.seq, status: row ? row.status : 'pending' };
  if (row?.status === 'ready') item.durationSeconds = Number(row.duration_seconds);
  return item;
}

/**
 * POST /books/:id/listen: plan the window and prepare its audio.
 * fromSeq null = the listener's page has no text yet: nothing is planned, the answer is 'processing'
 * (or 'end' past the last page) and the caller asks again once text lands.
 * pagesAhead defaults to the listener's setting (a follow-up job reads it again).
 * @param {{userId: string, book: Object, extraction: Object, fromSeq: number|null, voice: {snapshot, hash}, pagesAhead?: number}} args
 * @returns {Promise<{status: 200|402, body: Object, enqueued: boolean}>}
 */
async function listen({ userId, book, extraction, fromSeq, voice, pagesAhead }) {
  const [usage, rules, ahead] = await Promise.all([
    planService.getPlanUsage(userId),
    skipRules(userId, book.id, extraction.id),
    pagesAhead ?? listenerSettings.pagesAheadFor(userId),
  ]);
  const options = {
    isSkipped: (page) => isPageSkipped(page, rules),
    cached: new Set(),
    remainingSeconds: usage.remainingSeconds,
    pagesAhead: ahead,
    // Page types exist for exactly the pages that have text
    hasText: (page) => rules.pageTypes.has(page),
  };
  const plan = fromSeq === null
    ? { items: [], skippedSeqs: [], estimatedSeconds: 0, newSeconds: 0, stopReason: extraction.status === 'complete' ? 'end' : 'processing' }
    : await planFromStore(extraction, fromSeq, options, voice.hash);
  const quota = {
    plan: usage.plan,
    limitSeconds: usage.limitSeconds,
    usedSeconds: usage.usedSeconds,
    remainingSeconds: usage.remainingSeconds,
  };

  // The first clip is new and nothing is left today: report the window's cached clips, prepare nothing
  const spent = async () => {
    const unlimited = planWindow(await supabaseService.getSegmentsFromSeq(extraction.id, fromSeq, SEGMENT_BATCH), { ...options, remainingSeconds: Infinity });
    const rows = await segmentAudio.lookup(voice.hash, unlimited.items.map((i) => i.segment.text_sha256));
    const items = unlimited.items
      .filter((i) => rows.has(i.segment.text_sha256))
      .map((i) => toItem(i.segment, rows.get(i.segment.text_sha256)));
    return {
      status: 402,
      enqueued: false,
      body: { ...limitReached({ ...quota }).body, voiceKey: voice.hash, items },
    };
  };
  if (!plan.items.length && plan.stopReason === 'allowance') return spent();

  const before = await segmentAudio.ensureClips(
    plan.items.map((i) => ({ segment: i.segment, priority: i.offsetSeconds })),
    voice,
    { bookId: book.id, userId, extractionId: extraction.id },
  );
  // The generation ceiling stops the window at the first clip it would not make
  const cut = plan.items.findIndex((i) => before.refused?.has(i.segment.text_sha256));
  if (cut === 0 && before.unavailable) return { status: before.unavailable.status, enqueued: false, body: before.unavailable.body };
  if (cut === 0) return spent();
  if (cut > 0) Object.assign(plan, { items: plan.items.slice(0, cut), stopReason: 'allowance' });
  const items = plan.items.map((i) => {
    const row = before.get(i.segment.text_sha256);
    return toItem(i.segment, row?.status === 'ready' ? row : null);
  });
  const enqueued = items.some((item) => item.status !== 'ready');
  const followup = plan.stopReason === 'processing' && extraction.status === 'running' && plan.waitSeq !== undefined
    && await queueFollowup({ userId, bookId: book.id, extraction, fromSeq, voice, waitSeq: plan.waitSeq });

  logger.info('Listening window planned', {
    userId,
    bookId: book.id,
    fromSeq,
    voiceHash: voice.hash,
    items: items.length,
    ready: items.filter((item) => item.status === 'ready').length,
    newSeconds: Math.round(plan.newSeconds),
    stopReason: plan.stopReason,
    followup,
  });

  return {
    status: 200,
    enqueued,
    body: {
      voiceKey: voice.hash,
      estimatedSeconds: Math.round(plan.estimatedSeconds),
      stopReason: plan.stopReason,
      ...quota,
      items,
      skippedSeqs: plan.skippedSeqs,
    },
  };
}

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/**
 * POST /books/:id/listen/wait: hold the request until any of the listed clips is no longer pending
 * (ready, failed, or never queued = 'missing'), or the timeout passes. Replaces client polling:
 * one request per clip that becomes ready instead of one every 2 s. Statuses only, never counts
 * a page; URLs still come from GET /segments/:id/audio.
 * @param {{segments: Object[], voiceHash: string, timeoutMs: number, isAborted?: () => boolean}} args
 * @returns {Promise<{items: Object[], timedOut: boolean}>}
 */
async function waitForClips({ segments, voiceHash, timeoutMs, isAborted = () => false }) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const rows = await segmentAudio.lookup(voiceHash, segments.map((s) => s.text_sha256));
    const items = segments.map((segment) => {
      const row = rows.get(segment.text_sha256);
      const item = { segmentId: segment.id, seq: segment.seq, status: row ? row.status : 'missing' };
      if (row?.status === 'ready') item.durationSeconds = Number(row.duration_seconds);
      return item;
    });
    const settled = items.some((item) => item.status !== 'pending');
    const left = deadline - Date.now();
    if (settled || left <= 0 || isAborted()) return { items, timedOut: !settled };
    await sleep(Math.min(config.audio.clipWaitPollMs, left));
  }
}

function limitReached({ usedSeconds, limitSeconds, plan }) {
  return {
    status: 402,
    body: {
      error: 'DAILY_LIMIT_REACHED',
      message: "Today's time for new audio is used up. Already-voiced audio still plays; reading, the text view and chat still work.",
      usedSeconds,
      limitSeconds,
      remainingSeconds: Math.max(limitSeconds - usedSeconds, 0),
      plan,
      resetsAt: planService.nextResetUtc().toISOString(),
    },
  };
}

/**
 * GET /segments/:id/audio: the only place a clip URL is handed out. Cache only, never generates.
 * record_clip_listen charges the clip's seconds only when this listener requested it and has not
 * heard it before (one clip may run over); every other ready clip is delivered free, even at zero
 * minutes left. A new clip with no time left returns 402 and no URL.
 * @param {{userId: string, book: Object, segment: Object, voice: {hash: string}}} args
 * @returns {Promise<{status: 200|402, body: Object}>}
 */
async function deliver({ userId, book, segment, voice }) {
  const row = await supabaseService.getSegmentAudio(segment.text_sha256, voice.hash);
  if (!row || row.status !== 'ready') {
    return { status: 200, body: { status: row ? row.status : 'missing', cached: false, voiceKey: voice.hash } };
  }

  const recorded = await supabaseService.recordClipListen(userId, row.id, book.id);
  if (!recorded.allowed) return limitReached(recorded);

  if (recorded.counted) {
    logger.info('Clip counted toward the daily allowance', { userId, bookId: book.id, clipId: row.id, usedSeconds: recorded.usedSeconds, limitSeconds: recorded.limitSeconds });
  }
  return {
    status: 200,
    body: {
      status: 'ready',
      audioUrl: row.audio_url,
      durationSeconds: Number(row.duration_seconds),
      format: row.audio_format,
      cached: true,
      voiceKey: voice.hash,
      plan: recorded.plan,
      limitSeconds: recorded.limitSeconds,
      usedSeconds: recorded.usedSeconds,
      remainingSeconds: Math.max(recorded.limitSeconds - recorded.usedSeconds, 0),
      counted: recorded.counted,
    },
  };
}

module.exports = {
  DEFAULT_SKIPPED_TYPES,
  FRONT_MATTER_TYPES,
  isPageSkipped,
  skipRules,
  estimateSeconds,
  lastWindowPage,
  planWindow,
  queueFollowup,
  runFollowup,
  waitForClips,
  listen,
  deliver,
};
