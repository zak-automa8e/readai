jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
jest.mock('../../src/services/supabaseService', () => require('../helpers/fakeSupabase')());
jest.mock('../../src/services/llm', () => ({ ttsModel: () => 'test/tts', synthesize: jest.fn() }));

const crypto = require('crypto');
const config = require('../../src/config');
const logger = require('../../src/utils/logger');
const db = require('../../src/services/supabaseService');
const llm = require('../../src/services/llm');
const provider = require('../../src/services/llm/openrouterProvider');
const creditPause = require('../../src/services/audio/creditPause');
const segmentAudio = require('../../src/services/audio/segmentAudioService');
const handler = require('../../src/services/jobs/handlers/ttsSegment');
const { JobRunner } = require('../../src/services/jobs/jobRunner');

const sha = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');
const SNAPSHOT = segmentAudio.voiceSnapshot({ model: 'test/tts', baseVoice: 'Zephyr', instructions: null });
const VOICE = { snapshot: SNAPSHOT, hash: segmentAudio.snapshotHash(SNAPSHOT) };
const OWNER = { bookId: 'book-1', userId: 'user-1', extractionId: 'ext-1' };
const settings = { pollMs: 10, leaseRenewMs: 1000, retryBaseMs: 15000, stopTimeoutMs: 50, concurrency: {} };
const OUT_OF_CREDIT = () => Object.assign(new Error('OpenRouter /audio/speech failed with 402: {"reason":"weight_exceeds_budget"}'), { status: 402, nonRetriable: true, code: 'PROVIDER_OUT_OF_CREDIT' });
const pcmAudio = () => ({ pcm: Buffer.alloc(48000), sampleRate: 24000, channels: 1, bitsPerSample: 16, usage: { costUsd: 0.0002 } });

const waitFor = async (check, tries = 200) => {
  for (let i = 0; i < tries; i++) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error('condition not reached');
};
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

function segmentFor(text) {
  return db.addSegment({ extraction_id: 'ext-1', seq: 1, role: 'body', start_page: 1, end_page: 1, parts: [{ page: 1, chars: text.length }], text, text_sha256: sha(text), char_count: text.length });
}

const payloadOf = (segment) => ({ segmentId: segment.id, textSha256: segment.text_sha256, voiceHash: VOICE.hash, voiceSnapshot: SNAPSHOT });

let originalPauseMs;
beforeEach(() => {
  jest.clearAllMocks();
  db.reset();
  creditPause.reset();
  originalPauseMs = config.jobs.creditPauseMs;
});
afterEach(() => {
  config.jobs.creditPauseMs = originalPauseMs;
  creditPause.reset();
});

describe('classifying the provider error', () => {
  beforeEach(() => {
    config.llm.openrouter.apiKey = 'test-key';
    global.fetch = jest.fn();
  });

  it('marks an OpenRouter 402 as PROVIDER_OUT_OF_CREDIT', async () => {
    const body = { error: { message: 'budget', metadata: { reason: 'in_flight_budget_exhausted' } } };
    global.fetch.mockResolvedValue({ ok: false, status: 402, headers: new Headers(), json: async () => body, text: async () => JSON.stringify(body) });

    const error = await provider.synthesize({ text: 'hello', baseVoice: 'Zephyr' }).catch((e) => e);

    expect(error.status).toBe(402);
    expect(error.code).toBe('PROVIDER_OUT_OF_CREDIT');
    expect(error.nonRetriable).toBe(true);
    expect(creditPause.isCreditError(error)).toBe(true);
  });

  it('leaves other failures unclassified', async () => {
    global.fetch.mockResolvedValue({ ok: false, status: 500, headers: new Headers(), json: async () => ({}), text: async () => '{}' });

    const error = await provider.synthesize({ text: 'hello', baseVoice: 'Zephyr' }).catch((e) => e);

    expect(creditPause.isCreditError(error)).toBe(false);
  });
});

describe('the audio pause', () => {
  it('starts on an out-of-credit error from the TTS call, with one warning per pause', async () => {
    const one = segmentFor('first paragraph');
    const two = segmentFor('second paragraph');
    llm.synthesize.mockRejectedValue(OUT_OF_CREDIT());

    await expect(segmentAudio.generate(payloadOf(one))).rejects.toMatchObject({ code: 'PROVIDER_OUT_OF_CREDIT' });
    await expect(segmentAudio.generate(payloadOf(two))).rejects.toMatchObject({ code: 'PROVIDER_OUT_OF_CREDIT' });

    expect(creditPause.isPaused()).toBe(true);
    expect(handler.isPaused()).toBe(true);
    expect(logger.warn.mock.calls.filter(([message]) => /out of credit/.test(message))).toHaveLength(1);
  });

  it('is not started by other failures', async () => {
    llm.synthesize.mockRejectedValue(new Error('503 upstream'));

    await expect(segmentAudio.generate(payloadOf(segmentFor('a paragraph')))).rejects.toThrow('503');

    expect(creditPause.isPaused()).toBe(false);
  });

  it('is cleared by the first successful TTS call after the cool-down', async () => {
    config.jobs.creditPauseMs = 30;
    llm.synthesize.mockRejectedValueOnce(OUT_OF_CREDIT());
    await segmentAudio.generate(payloadOf(segmentFor('first paragraph'))).catch(() => {});
    expect(creditPause.isPaused()).toBe(true);

    await sleep(40);
    expect(creditPause.isPaused()).toBe(false);
    llm.synthesize.mockResolvedValue(pcmAudio());
    await segmentAudio.generate(payloadOf(segmentFor('second paragraph')));
    expect(creditPause.isPaused()).toBe(false);

    // A new out-of-credit error after that is a new pause with its own warning
    llm.synthesize.mockRejectedValueOnce(OUT_OF_CREDIT());
    config.jobs.creditPauseMs = 60000;
    await segmentAudio.generate(payloadOf(segmentFor('third paragraph'))).catch(() => {});
    expect(creditPause.isPaused()).toBe(true);
    expect(logger.warn.mock.calls.filter(([message]) => /out of credit/.test(message))).toHaveLength(2);
  });

  it('starts another pause when the probe after the cool-down is out of credit again', async () => {
    config.jobs.creditPauseMs = 30;
    llm.synthesize.mockRejectedValue(OUT_OF_CREDIT());
    await segmentAudio.generate(payloadOf(segmentFor('first paragraph'))).catch(() => {});
    await sleep(40);

    await segmentAudio.generate(payloadOf(segmentFor('second paragraph'))).catch(() => {});

    expect(creditPause.isPaused()).toBe(true);
  });
});

describe('the job runner while audio is paused', () => {
  function runnerFor(jobs) {
    const queue = [...jobs];
    const runnerDb = {
      claimJobs: jest.fn(async (worker, kinds, n) => queue.filter((j) => kinds.includes(j.kind)).splice(0, n)
        .map((j) => { queue.splice(queue.indexOf(j), 1); return { status: 'running', locked_by: worker, ...j }; })),
      updateClaimedJob: jest.fn(async () => true),
    };
    return { runnerDb, runner: new JobRunner({ db: runnerDb, settings, workerId: 'w1' }).register('tts_segment', handler, 2) };
  }
  const ttsJob = (segment) => ({ id: 'job-1', kind: 'tts_segment', attempts: 1, max_attempts: 5, payload: payloadOf(segment) });

  let runner;
  afterEach(async () => {
    if (runner) await runner.stop(10);
  });

  it('claims no tts_segment job during the pause and claims again after it', async () => {
    config.jobs.creditPauseMs = 150;
    const segment = segmentFor('a paragraph');
    llm.synthesize.mockResolvedValue(pcmAudio());
    const built = runnerFor([ttsJob(segment)]);
    runner = built.runner;
    creditPause.trip(OUT_OF_CREDIT());

    runner.start();
    await sleep(80);
    expect(built.runnerDb.claimJobs).not.toHaveBeenCalled();

    await waitFor(() => built.runnerDb.updateClaimedJob.mock.calls.some((c) => c[2].status === 'done'));
    expect(built.runnerDb.claimJobs).toHaveBeenCalled();
    expect(db.audioRow(segment.text_sha256, VOICE.hash).status).toBe('ready');
  });

  it('a 402 fails the job without retrying it and pauses the queue', async () => {
    const segment = segmentFor('a paragraph');
    llm.synthesize.mockRejectedValue(OUT_OF_CREDIT());
    const built = runnerFor([ttsJob(segment)]);
    runner = built.runner;

    runner.start();
    await waitFor(() => db.audioRow(segment.text_sha256, VOICE.hash)?.status === 'failed');

    expect(built.runnerDb.updateClaimedJob).toHaveBeenCalledWith('job-1', 'w1', expect.objectContaining({ status: 'failed' }));
    expect(creditPause.isPaused()).toBe(true);
  });
});

describe('retry rounds while audio is paused', () => {
  function failedClip(text) {
    const segment = segmentFor(text);
    const base = `tts:${VOICE.hash}:${segment.text_sha256}`;
    db.state.segmentAudio.push({ text_sha256: segment.text_sha256, voice_snapshot_sha256: VOICE.hash, status: 'failed', error: '402' });
    db.state.jobs.push({ id: 'j1', idempotency_key: base, status: 'failed' });
    return { segment, base };
  }

  it('enqueues no retry round and leaves the failed clip failed', async () => {
    const { segment, base } = failedClip('failed paragraph');
    creditPause.trip(OUT_OF_CREDIT());

    await segmentAudio.ensureClips([{ segment, priority: 0 }], VOICE, OWNER);

    expect(db.state.jobs.map((j) => j.idempotency_key)).toEqual([base]);
    expect(db.audioRow(segment.text_sha256, VOICE.hash).status).toBe('failed');
  });

  it('still queues the first job of a clip that was never requested', async () => {
    creditPause.trip(OUT_OF_CREDIT());

    await segmentAudio.ensureClips([{ segment: segmentFor('new paragraph'), priority: 0 }], VOICE, OWNER);

    expect(db.state.jobs).toHaveLength(1);
  });

  it('retries again once the pause is over', async () => {
    const { segment, base } = failedClip('failed paragraph');
    creditPause.trip(OUT_OF_CREDIT());
    creditPause.reset();

    await segmentAudio.ensureClips([{ segment, priority: 0 }], VOICE, OWNER);

    expect(db.state.jobs.map((j) => j.idempotency_key)).toEqual([base, `${base}:retry1`]);
    expect(db.audioRow(segment.text_sha256, VOICE.hash).status).toBe('pending');
  });
});
