jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
jest.mock('../../src/services/supabaseService', () => require('../helpers/fakeSupabase')());
jest.mock('../../src/middleware/authMiddleware', () => ({
  authenticateUser: (req, res, next) => {
    req.user = { id: req.headers['x-test-user'] || 'owner' };
    next();
  },
}));
jest.mock('../../src/services/llm', () => ({ extractBlocks: jest.fn(), synthesize: jest.fn() }));
jest.mock('../../src/services/chat/bookChatService', () => ({ answer: jest.fn(), BookTooLargeError: class extends Error {} }));

const express = require('express');
const request = require('supertest');
const db = require('../../src/services/supabaseService');
const llm = require('../../src/services/llm');
const chat = require('../../src/services/chat/bookChatService');

const app = express();
app.use(express.json());
app.use('/api/pages', require('../../src/routes/pageRoutes'));
app.use('/api/chat', require('../../src/routes/chatRoutes'));

const BOOK = 'b0000000-0000-4000-8000-000000000001';
const pcm = (seconds) => ({ pcm: Buffer.alloc(seconds * 48000), sampleRate: 24000, channels: 1, bitsPerSample: 16, usage: {} });
const ANSWER = { text: 'answer', tokensUsed: { prompt: 1, candidates: 1, cached: 0, total: 2 }, costUsd: 0.001 };

let user = 0;
let owner;

const textPage = (body = {}) => request(app).post('/api/pages/text').set('x-test-user', owner)
  .send({ bookId: BOOK, pageNumber: 1, imageData: 'data:image/png;base64,AAAA', ...body });
const audioPage = (body = {}) => request(app).post('/api/pages/audio').set('x-test-user', owner)
  .send({ bookId: BOOK, pageNumber: 1, text: 'hello', ...body });
const ask = () => request(app).post('/api/chat/message').set('x-test-user', owner).send({ conversationId: 'c1', message: 'why?' });

const used = () => db.state.listenUsage.reduce((sum, u) => sum + u.seconds, 0);
const spend = (seconds) => db.state.listenUsage.push({ user_id: owner, seconds, charged: true, usage_date: db.state.today });
const subscribe = (plan) => db.state.subscriptions.set(owner, { plan_id: plan, status: 'active', ends_at: null });

beforeEach(() => {
  jest.clearAllMocks();
  owner = `user-${++user}`; // a fresh user per test keeps the per-minute chat limiter out of the way
  db.reset();
  db.addBook({ id: BOOK, user_id: owner });
  Object.assign(db, {
    getPageTextByBookAndNumber: jest.fn(async () => null),
    getOrCreatePage: jest.fn(async () => ({ id: 'page-1' })),
    savePageText: jest.fn(),
    getPageAudioByBookAndNumber: jest.fn(async () => null),
    saveAudioFile: jest.fn(async () => 'https://public.test/page.wav'),
    savePageAudio: jest.fn(),
    getConversationById: jest.fn(async () => ({ id: 'c1', user_id: owner, book_id: BOOK })),
    getConversationMessages: jest.fn(async () => []),
    createMessage: jest.fn(async () => ({ id: 'm1' })),
  });
  llm.extractBlocks.mockResolvedValue({ blocks: [{ role: 'body', text: 'words' }] });
  llm.synthesize.mockResolvedValue(pcm(10));
  chat.answer.mockResolvedValue(ANSWER);
});

describe('legacy page routes', () => {
  it('charges new audio its real length and new text its fixed cost', async () => {
    expect((await audioPage()).status).toBe(200);
    expect(used()).toBe(10);
    expect((await textPage()).status).toBe(200);
    expect(used()).toBe(15);
  });

  it('refuses both at the cap without calling a model', async () => {
    spend(60);

    for (const res of [await textPage(), await audioPage(), await audioPage({ forceRefresh: true })]) {
      expect(res.status).toBe(402);
      expect(res.body.error).toBe('DAILY_LIMIT_REACHED');
    }
    expect(llm.extractBlocks).not.toHaveBeenCalled();
    expect(llm.synthesize).not.toHaveBeenCalled();
  });

  it('serves cached text and audio at the cap, uncharged', async () => {
    spend(60);
    db.getPageTextByBookAndNumber.mockResolvedValue({ extracted_text: { body: 'old' } });
    db.getPageAudioByBookAndNumber.mockResolvedValue({ audio_url: 'https://public.test/old.wav' });

    expect((await textPage()).body).toMatchObject({ cached: true });
    expect((await audioPage()).body).toMatchObject({ cached: true, audioUrl: 'https://public.test/old.wav' });
    expect(used()).toBe(60);
  });

  it('does not charge a failed model call', async () => {
    llm.extractBlocks.mockRejectedValue(new Error('model down'));
    llm.synthesize.mockRejectedValue(new Error('model down'));

    expect((await textPage()).status).toBe(500);
    expect((await audioPage()).status).toBe(500);
    expect(used()).toBe(0);
  });

  it('gives a paying plan its own allowance', async () => {
    subscribe('basic');
    spend(60);

    expect((await audioPage()).status).toBe(200);
  });

  it('calls no model when the count cannot be taken', async () => {
    db.reserveListenSeconds.mockRejectedValue(new Error('function does not exist'));

    expect((await audioPage()).status).toBe(503);
    expect((await textPage()).status).toBe(503);
    expect(llm.synthesize).not.toHaveBeenCalled();
    expect(llm.extractBlocks).not.toHaveBeenCalled();
  });
});

describe('chat daily cap', () => {
  it.each([['free', 20], ['basic', 50], ['pro', 100]])('%s plan: %i questions, then 429', async (plan, cap) => {
    subscribe(plan);
    for (let i = 0; i < cap - 1; i++) db.state.chatUsage.push({ user_id: owner, usage_date: db.state.today });

    expect((await ask()).status).toBe(200);
    const res = await ask();

    expect(res.status).toBe(429);
    expect(res.body).toMatchObject({ error: 'CHAT_DAILY_LIMIT_REACHED', limit: cap });
    expect(chat.answer).toHaveBeenCalledTimes(1);
  });

  it('holds the cap for parallel requests', async () => {
    for (let i = 0; i < 15; i++) db.state.chatUsage.push({ user_id: owner, usage_date: db.state.today });
    const results = await Promise.all(Array.from({ length: 8 }, ask));

    expect(results.filter((r) => r.status === 200)).toHaveLength(5);
    expect(chat.answer).toHaveBeenCalledTimes(5);
  });

  it('does not count a question whose model call failed', async () => {
    chat.answer.mockRejectedValueOnce(new Error('model down'));

    expect((await ask()).status).toBeGreaterThanOrEqual(500);
    expect(db.state.chatUsage).toHaveLength(0);
  });

  it('calls no model when the count cannot be taken', async () => {
    db.recordChatQuestion.mockRejectedValue(new Error('function does not exist'));

    expect((await ask()).status).toBe(503);
    expect(chat.answer).not.toHaveBeenCalled();
  });
});
