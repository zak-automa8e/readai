jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
jest.mock('../../src/services/supabaseService', () => require('../helpers/fakeSupabase')());
jest.mock('../../src/middleware/authMiddleware', () => ({
  authenticateUser: (req, res, next) => {
    req.user = { id: req.headers['x-test-user'] || 'user-1' };
    next();
  },
}));
jest.mock('../../src/services/llm', () => ({ extractionModel: () => 'test/model', ttsModel: () => 'test/tts', synthesize: jest.fn() }));
jest.mock('../../src/services/jobs/jobRunner', () => ({ wake: jest.fn() }));

const crypto = require('crypto');
const express = require('express');
const request = require('supertest');
const db = require('../../src/services/supabaseService');
const voicePersonaService = require('../../src/services/voicePersonaService');
const segmentAudio = require('../../src/services/audio/segmentAudioService');
const creditPause = require('../../src/services/audio/creditPause');

const app = express();
app.use(express.json());
app.use('/api/books', require('../../src/routes/segmentsRoutes'));
app.use('/api/segments', require('../../src/routes/segmentAudioRoutes'));

const sha = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');
const BOOK = 'b0000000-0000-4000-8000-000000000001';
const segId = (n) => `5e000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const OUT_OF_CREDIT = () => Object.assign(new Error('402'), { status: 402, code: 'PROVIDER_OUT_OF_CREDIT' });
let voiceKey;

beforeEach(async () => {
  jest.clearAllMocks();
  require('../../src/config').audio.pagesAhead = 1;
  db.reset();
  creditPause.reset();
  jest.spyOn(voicePersonaService, 'getAccessiblePersona').mockResolvedValue(null);
  db.addBook({ id: BOOK, user_id: 'user-1', content_sha256: 'sha-1' });
  db.state.extractions.set('ext-1', { id: 'ext-1', content_sha256: 'sha-1', status: 'complete', pages_total: 2, finalized_through_page: 2, prompt_version: 2, model: 'test/model' });
  for (let seq = 1; seq <= 2; seq++) {
    const text = `paragraph ${seq}`;
    db.addSegment({ id: segId(seq), extraction_id: 'ext-1', seq, role: 'body', start_page: seq, end_page: seq, parts: [{ page: seq, chars: text.length }], text, text_sha256: sha(text), char_count: 300 });
  }
  voiceKey = (await segmentAudio.resolveListenerVoice('user-1')).hash;
});

afterEach(() => creditPause.reset());

const PAUSE = { reason: 'provider_credit', retryAfterSeconds: expect.any(Number) };

describe('what the reader sees while audio is paused for credit', () => {
  it('POST /listen says why its clips are not coming', async () => {
    creditPause.trip(OUT_OF_CREDIT());

    const res = await request(app).post(`/api/books/${BOOK}/listen`).send({ fromSeq: 1 });

    expect(res.status).toBe(200);
    expect(res.body.audioPause).toEqual(PAUSE);
    expect(res.body.audioPause.retryAfterSeconds).toBeGreaterThan(0);
    expect(res.body.items.every((item) => item.status === 'pending')).toBe(true);
  });

  it('POST /listen/wait says why, once the clips stop pending as failed', async () => {
    db.state.segmentAudio.push({ text_sha256: sha('paragraph 1'), voice_snapshot_sha256: voiceKey, status: 'failed', error: '402' });
    creditPause.trip(OUT_OF_CREDIT());

    const res = await request(app).post(`/api/books/${BOOK}/listen/wait`).send({ segmentIds: [segId(1)], voiceKey, timeoutSeconds: 1 });

    expect(res.status).toBe(200);
    expect(res.body.items[0].status).toBe('failed');
    expect(res.body.audioPause).toEqual(PAUSE);
  });

  it('GET /segments/:id/audio says why when the clip is not ready', async () => {
    creditPause.trip(OUT_OF_CREDIT());

    const res = await request(app).get(`/api/segments/${segId(1)}/audio`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'missing', audioPause: PAUSE });
  });

  it('says nothing about a clip that is ready', async () => {
    db.state.segmentAudio.push({ text_sha256: sha('paragraph 1'), voice_snapshot_sha256: voiceKey, status: 'ready', audio_url: 'https://public.test/c.wav', audio_format: 'wav', duration_seconds: 2 });
    creditPause.trip(OUT_OF_CREDIT());

    const res = await request(app).get(`/api/segments/${segId(1)}/audio`);

    expect(res.body.status).toBe('ready');
    expect(res.body.audioPause).toBeUndefined();
  });

  it('carries no notice when audio is not paused', async () => {
    const listen = await request(app).post(`/api/books/${BOOK}/listen`).send({ fromSeq: 1 });
    const audio = await request(app).get(`/api/segments/${segId(1)}/audio`);

    expect(listen.body.audioPause).toBeUndefined();
    expect(audio.body.audioPause).toBeUndefined();
  });
});
