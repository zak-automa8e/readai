jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
jest.mock('../../src/services/supabaseService', () => require('../helpers/fakeSupabase')());
jest.mock('../../src/middleware/authMiddleware', () => ({
  authenticateUser: (req, res, next) => {
    req.user = { id: req.headers['x-test-user'] || 'owner' };
    next();
  },
}));
jest.mock('../../src/services/llm/openrouterProvider', () => ({ complete: jest.fn(), isConfigured: () => true }));
jest.mock('../../src/services/extraction/pdfSource', () => ({
  downloadBookPdf: jest.fn(async () => Buffer.from('%PDF')), rememberPdf: jest.fn(async () => 'book.pdf'), sha256: () => 'sha',
}));
jest.mock('../../src/services/extraction/pageRenderer', () => ({
  pageCount: jest.fn(async () => 100), cutPages: jest.fn(async () => Buffer.from('cut')),
}));

const express = require('express');
const request = require('supertest');
const db = require('../../src/services/supabaseService');
const openrouter = require('../../src/services/llm/openrouterProvider');

const app = express();
app.use(express.json());
app.use('/api/chat', require('../../src/routes/chatRoutes'));

const BOOK = 'b0000000-0000-4000-8000-000000000001';
const usage = { promptTokens: 1, completionTokens: 1, cachedTokens: 0, costUsd: 0.001 };
const reply = (text) => ({ text, usage });
const post = (path, body) => request(app).post(`/api/chat/${path}`).set('x-test-user', 'reader').send(body);
const ask = () => post('message', { conversationId: 'c1', message: 'why?' });

beforeEach(() => {
  jest.clearAllMocks();
  db.reset();
  db.addBook({ id: BOOK, user_id: 'reader' });
  Object.assign(db, {
    getBookOutline: jest.fn(async () => ({ sections: [{ start: 1, end: 100 }] })),
    getConversationById: jest.fn(async () => ({ id: 'c1', user_id: 'reader', book_id: BOOK })),
    getConversationByBookId: jest.fn(async () => ({ id: 'c1' })),
    getConversationMessages: jest.fn(async () => []),
    createMessage: jest.fn(async () => ({ id: 'm1' })),
    ensureUserHasBookAccess: jest.fn(async () => true),
  });
  openrouter.complete
    .mockResolvedValueOnce(reply('{"pages":[1]}'))
    .mockResolvedValueOnce(reply('not in these pages'))
    .mockResolvedValueOnce(reply('{"missing":true}'))
    .mockResolvedValueOnce(reply('the answer'));
});

describe('chat on a long book', () => {
  it('counts a question once when it is asked again with the whole book', async () => {
    const res = await ask();

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, message: 'the answer', messageId: 'm1', tokensUsed: { total: 8 } });
    expect(db.state.chatUsage).toHaveLength(1);
    expect(db.createMessage).toHaveBeenLastCalledWith(expect.objectContaining({ role: 'assistant', content: 'the answer', cost: 0.004 }));
  });

  it('does not count or store a question whose whole-book retry failed', async () => {
    const failure = Object.assign(new Error('out of credit'), { nonRetriable: true });
    openrouter.complete.mockReset()
      .mockResolvedValueOnce(reply('{"pages":[1]}'))
      .mockResolvedValueOnce(reply('not in these pages'))
      .mockResolvedValueOnce(reply('{"missing":true}'))
      .mockRejectedValueOnce(failure);

    expect((await ask()).status).toBe(500);
    expect(db.state.chatUsage).toHaveLength(0);
    expect(db.createMessage).not.toHaveBeenCalled();
  });

  it('keeps answering a long conversation, whatever its old messages hold', async () => {
    const history = Array.from({ length: 60 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `m${i}` }));
    history[57].content = 'x'.repeat(20000);
    history[59].content = '';
    db.getConversationMessages.mockResolvedValue(history);

    expect((await ask()).status).toBe(200);
    const sent = JSON.stringify(openrouter.complete.mock.calls[1][0].messages);
    expect(sent).toContain('m58');
    expect(sent).toContain('x'.repeat(20000));
    expect(sent).not.toContain('"m48"');
  });

  it('answers nothing about a book the reader may no longer open', async () => {
    db.state.books.get(BOOK).user_id = 'someone-else';

    expect((await ask()).status).toBe(403);
    expect(openrouter.complete).not.toHaveBeenCalled();
    expect(db.state.chatUsage).toHaveLength(0);
  });

  it('is ready without uploading anything', async () => {
    const res = await request(app).get(`/api/chat/conversation/${BOOK}`).set('x-test-user', 'reader');

    expect(res.body.conversation).toMatchObject({ hasActiveCache: true, cacheExpiresAt: null });
    expect((await post('upload-book', { bookId: BOOK, title: 't' })).body).toMatchObject({ success: true, conversationId: 'c1' });
    expect(openrouter.complete).not.toHaveBeenCalled();
  });
});
