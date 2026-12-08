jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
jest.mock('../../src/services/supabaseService', () => require('../helpers/fakeSupabase')());
jest.mock('../../src/middleware/authMiddleware', () => ({
  authenticateUser: (req, res, next) => {
    req.user = { id: req.headers['x-test-user'] || 'user-1' };
    next();
  },
  optionalAuth: (req, res, next) => next(),
}));
jest.mock('../../src/services/llm', () => ({ extractionModel: () => 'test/model', ttsModel: () => 'test/tts', synthesize: jest.fn() }));

const express = require('express');
const request = require('supertest');
const db = require('../../src/services/supabaseService');
const voicePersonaService = require('../../src/services/voicePersonaService');
const segmentAudio = require('../../src/services/audio/segmentAudioService');

const app = express();
app.use(express.json());
app.use('/api/voice-personas', require('../../src/routes/voicePersonaRoutes'));

const CALM = { id: 'p-calm', user_id: 'user-1', name: 'Calm', base_voice_name: 'Zephyr', pace: 'slow', tone: 'calm' };
const BRIGHT = { id: 'p-bright', user_id: 'user-1', name: 'Bright', base_voice_name: 'Puck', pace: 'fast', tone: 'happy' };
const hashOf = (p) => segmentAudio.snapshotHash(segmentAudio.voiceSnapshot({
  model: 'test/tts', baseVoice: p.base_voice_name, instructions: voicePersonaService.buildPrompt(p),
}));
const heard = (user, book, page, voiceHash, at) => db.state.dailyUsage.push({
  user_id: user, usage_date: '2026-12-01', book_id: book, page_number: page, voice_hash: voiceHash, first_listened_at: at,
});

beforeEach(() => {
  db.reset();
  jest.spyOn(voicePersonaService, 'getUserPersonas').mockResolvedValue([CALM, BRIGHT]);
});

afterEach(() => jest.restoreAllMocks());

describe('GET /api/voice-personas/usage', () => {
  it('counts pages and books heard in each voice, newest listen last', async () => {
    heard('user-1', 'book-a', 1, hashOf(CALM), '2026-12-01T10:00:00Z');
    heard('user-1', 'book-a', 2, hashOf(CALM), '2026-12-03T10:00:00Z');
    heard('user-1', 'book-b', 1, hashOf(CALM), '2026-12-02T10:00:00Z');
    heard('user-1', 'book-a', 1, 'hash-of-an-old-version', '2026-11-01T10:00:00Z');
    heard('user-1', 'book-a', 9, null, '2026-10-01T10:00:00Z');
    heard('user-2', 'book-c', 1, hashOf(CALM), '2026-12-05T10:00:00Z');

    const res = await request(app).get('/api/voice-personas/usage');

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      'p-calm': { pages: 3, books: 2, lastHeardAt: '2026-12-03T10:00:00Z' },
      'p-bright': { pages: 0, books: 0, lastHeardAt: null },
    });
  });

  it('returns 500 when the usage read fails', async () => {
    db.listVoicePageUsage.mockRejectedValueOnce(new Error('db down'));
    const res = await request(app).get('/api/voice-personas/usage');
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('VOICE_USAGE_FAILED');
  });
});
