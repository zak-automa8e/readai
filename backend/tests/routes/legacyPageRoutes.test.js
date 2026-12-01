jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
jest.mock('../../src/services/supabaseService', () => require('../helpers/fakeSupabase')());
jest.mock('../../src/middleware/authMiddleware', () => ({
  authenticateUser: (req, res, next) => {
    req.user = { id: req.headers['x-test-user'] || 'owner' };
    next();
  },
}));
jest.mock('../../src/services/pageCacheService', () => ({
  getOrExtractPageText: jest.fn(async () => ({ cached: true, text: { body: 'cached page text' }, processingTime: 1 })),
  getOrGeneratePageAudio: jest.fn(async () => ({ cached: true, audioUrl: 'https://public.test/page.wav', duration: 3, processingTime: 1 })),
}));

const express = require('express');
const request = require('supertest');
const db = require('../../src/services/supabaseService');
const pageCache = require('../../src/services/pageCacheService');

const app = express();
app.use(express.json());
app.use('/api/pages', require('../../src/routes/pageRoutes'));

const BOOK = 'b0000000-0000-4000-8000-000000000001';
const as = (user) => ({
  text: (body = {}) => request(app).post('/api/pages/text').set('x-test-user', user).send({ bookId: BOOK, pageNumber: 1, imageData: 'data:image/png;base64,AAAA', ...body }),
  audio: (body = {}) => request(app).post('/api/pages/audio').set('x-test-user', user).send({ bookId: BOOK, pageNumber: 1, text: 'hello', ...body }),
});

beforeEach(() => {
  jest.clearAllMocks();
  db.reset();
  db.addBook({ id: BOOK, user_id: 'owner', visibility: 'public' });
  db.state.userBooks.push({ user_id: 'owner', book_id: BOOK, mode: null }, { user_id: 'reader', book_id: BOOK, mode: null });
});

describe.each([
  ['POST /api/pages/text', 'text', () => pageCache.getOrExtractPageText],
  ['POST /api/pages/audio', 'audio', () => pageCache.getOrGeneratePageAudio],
])('%s', (name, call, service) => {
  it('serves the owner and a reader of a public book', async () => {
    expect((await as('owner')[call]()).status).toBe(200);
    expect((await as('reader')[call]()).status).toBe(200);
    expect(service()).toHaveBeenCalledTimes(2);
  });

  it('refuses a user who does not have the book, even when the page is cached', async () => {
    const res = await as('stranger')[call]();

    expect(res.status).toBe(403);
    expect(res.body.error).toBe('FORBIDDEN');
    expect(service()).not.toHaveBeenCalled();
  });

  it('refuses an unknown book', async () => {
    const res = await as('owner')[call]({ bookId: 'b0000000-0000-4000-8000-0000000000ff' });

    expect(res.status).toBe(403);
    expect(service()).not.toHaveBeenCalled();
  });

  it('refuses a reader once the owner made the book private, but not the owner', async () => {
    db.state.books.get(BOOK).visibility = 'private';

    const reader = await as('reader')[call]();

    expect(reader.status).toBe(403);
    expect(reader.body.error).toBe('BOOK_PRIVATE');
    expect(service()).not.toHaveBeenCalled();
    expect((await as('owner')[call]()).status).toBe(200);
  });

  it('refuses everyone, the owner included, once the book is deleted', async () => {
    db.state.books.get(BOOK).deleted_at = '2026-11-20T10:00:00Z';

    const owner = await as('owner')[call]();
    const reader = await as('reader')[call]();

    expect(owner.status).toBe(403);
    expect(owner.body.error).toBe('BOOK_DELETED');
    expect(reader.body.error).toBe('BOOK_DELETED');
    expect(service()).not.toHaveBeenCalled();
  });

  it('still answers 400 for a request with no bookId', async () => {
    const res = await as('owner')[call]({ bookId: undefined });

    expect(res.status).toBe(400);
    expect(service()).not.toHaveBeenCalled();
  });
});
