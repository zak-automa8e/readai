jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
jest.mock('../../src/services/supabaseService', () => ({ adminClient: { rpc: jest.fn() } }));
jest.mock('../../src/middleware/authMiddleware', () => ({
  authenticateUser: (req, res, next) => {
    req.user = { id: 'user-1' };
    next();
  },
  optionalAuth: (req, res, next) => next(),
}));
jest.mock('../../src/services/llm', () => ({ synthesize: jest.fn() }));

const express = require('express');
const request = require('supertest');
const db = require('../../src/services/supabaseService');
const llm = require('../../src/services/llm');

const app = express();
app.use(express.json());
app.use('/api/voice-personas', require('../../src/routes/voicePersonaRoutes'));

let count;
const preview = () => request(app).post('/api/voice-personas/preview').send({ preview_text: 'hello' });

beforeEach(() => {
  jest.clearAllMocks();
  count = 0;
  // Stands in for reserve_voice_preview / release_voice_preview, without the cooldown
  db.adminClient.rpc.mockImplementation(async (name, args) => {
    if (name === 'release_voice_preview') {
      count -= 1;
      return { data: null, error: null };
    }
    if (count >= args.p_limit) return { data: { allowed: false, remaining: 0 }, error: null };
    count += 1;
    return { data: { allowed: true, remaining: args.p_limit - count }, error: null };
  });
  llm.synthesize.mockResolvedValue({ pcm: Buffer.alloc(100), sampleRate: 24000, channels: 1, bitsPerSample: 16, usage: {} });
});

it('allows ten previews a day, also when asked in parallel', async () => {
  const results = await Promise.all(Array.from({ length: 15 }, preview));

  expect(results.filter((r) => r.status === 200)).toHaveLength(10);
  expect(results.filter((r) => r.status === 429)).toHaveLength(5);
  expect(llm.synthesize).toHaveBeenCalledTimes(10);
});

it('does not count a preview whose model call failed', async () => {
  llm.synthesize.mockRejectedValueOnce(new Error('model down'));

  expect((await preview()).status).toBe(500);
  expect(count).toBe(0);
});

it('calls no model when the count cannot be taken', async () => {
  db.adminClient.rpc.mockResolvedValue({ data: null, error: new Error('function does not exist') });

  expect((await preview()).status).toBe(503);
  expect(llm.synthesize).not.toHaveBeenCalled();
});
