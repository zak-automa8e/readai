jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
jest.mock('../../src/services/supabaseService', () => require('../helpers/fakeSupabase')());
jest.mock('../../src/middleware/authMiddleware', () => ({
  authenticateUser: (req, res, next) => {
    req.user = { id: req.headers['x-test-user'] || 'reader-1' };
    next();
  },
  optionalAuth: (req, res, next) => {
    req.user = req.headers['x-test-user'] ? { id: req.headers['x-test-user'] } : null;
    next();
  },
}));
jest.mock('../../src/services/jobs/jobRunner', () => ({ wake: jest.fn() }));

const express = require('express');
const request = require('supertest');
const db = require('../../src/services/supabaseService');

const app = express();
app.use(express.json());
app.use('/api/books', require('../../src/routes/booksRoutes'));

const put = (bookId, body, user = 'reader-1') => request(app).put(`/api/books/${bookId}/rating`).set('x-test-user', user).send(body);
const reviews = (bookId, query = '', user) => {
  const req = request(app).get(`/api/books/public/${bookId}/reviews${query}`);
  return user ? req.set('x-test-user', user) : req;
};

const addPublic = (id, extra = {}) => db.addBook({ id, title: `Title ${id}`, visibility: 'public', category: 'history', user_id: 'owner-1', shared_at: '2026-11-01T00:00:00.000Z', ...extra });
const addToLibrary = (userId, bookId) => db.state.userBooks.push({ user_id: userId, book_id: bookId });

beforeEach(() => {
  jest.clearAllMocks();
  db.reset();
  db.state.profiles.set('owner-1', 'Amina');
  db.state.profiles.set('reader-1', 'sara@example.com');
  db.state.profiles.set('reader-2', 'Omar');
  addPublic('b-1');
  addToLibrary('reader-1', 'b-1');
});

describe('PUT /api/books/:bookId/rating', () => {
  it('stores a rating with a trimmed review and returns it', async () => {
    const res = await put('b-1', { rating: 4, review: '  Clear and warm.  ' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, rating: { rating: 4, review: 'Clear and warm.', updatedAt: expect.any(String) } });
    expect(db.state.ratings).toHaveLength(1);
    expect(db.state.ratings[0]).toMatchObject({ book_id: 'b-1', user_id: 'reader-1', rating: 4, review: 'Clear and warm.' });
  });

  it('changes the existing rating instead of adding a second one', async () => {
    await put('b-1', { rating: 4, review: 'Good' });
    const res = await put('b-1', { rating: 2 });

    expect(res.status).toBe(200);
    expect(db.state.ratings).toHaveLength(1);
    expect(db.state.ratings[0]).toMatchObject({ rating: 2, review: null });
  });

  it('treats an empty or blank review as no review', async () => {
    await put('b-1', { rating: 5, review: '   ' });

    expect(db.state.ratings[0].review).toBeNull();
  });

  it('accepts a review of exactly 1000 characters and rejects 1001', async () => {
    expect((await put('b-1', { rating: 3, review: 'a'.repeat(1000) })).status).toBe(200);

    const res = await put('b-1', { rating: 3, review: 'a'.repeat(1001) });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('INVALID_REVIEW');
  });

  it('measures the review after trimming', async () => {
    expect((await put('b-1', { rating: 3, review: `  ${'a'.repeat(1000)}  ` })).status).toBe(200);
  });

  it.each([[0], [6], [-1], [3.5], ['4'], [null], [undefined]])('rejects rating %p with 400', async (rating) => {
    const res = await put('b-1', { rating });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('INVALID_RATING');
    expect(db.state.ratings).toHaveLength(0);
  });

  it('rejects a review that is not text with 400', async () => {
    const res = await put('b-1', { rating: 4, review: 12 });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('INVALID_REVIEW');
  });

  it('refuses the owner with 403', async () => {
    addToLibrary('owner-1', 'b-1');

    const res = await put('b-1', { rating: 5 }, 'owner-1');

    expect(res.status).toBe(403);
    expect(res.body.error).toBe('OWNER_CANNOT_RATE');
    expect(db.state.ratings).toHaveLength(0);
  });

  it('refuses a reader who does not have the book with 403', async () => {
    const res = await put('b-1', { rating: 5 }, 'reader-2');

    expect(res.status).toBe(403);
    expect(res.body.error).toBe('NOT_IN_LIBRARY');
    expect(db.state.ratings).toHaveLength(0);
  });

  it('refuses a rating once the owner made the book private with 403', async () => {
    db.state.books.get('b-1').visibility = 'private';

    const res = await put('b-1', { rating: 5 });

    expect(res.status).toBe(403);
    expect(res.body.error).toBe('BOOK_PRIVATE');
  });

  it('answers 404 for a book that does not exist', async () => {
    expect((await put('nope', { rating: 5 })).status).toBe(404);
  });
});

describe('DELETE /api/books/:bookId/rating', () => {
  it('removes only the caller\'s rating', async () => {
    addToLibrary('reader-2', 'b-1');
    await put('b-1', { rating: 4, review: 'Fine' });
    await put('b-1', { rating: 2 }, 'reader-2');

    const res = await request(app).delete('/api/books/b-1/rating').set('x-test-user', 'reader-1');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true });
    expect(db.state.ratings.map((r) => r.user_id)).toEqual(['reader-2']);
  });

  it('succeeds when there is nothing to remove', async () => {
    expect((await request(app).delete('/api/books/b-1/rating').set('x-test-user', 'reader-1')).status).toBe(200);
  });

  it('still lets a reader remove their rating after the book went private', async () => {
    await put('b-1', { rating: 4 });
    db.state.books.get('b-1').visibility = 'private';

    const res = await request(app).delete('/api/books/b-1/rating').set('x-test-user', 'reader-1');

    expect(res.status).toBe(200);
    expect(db.state.ratings).toHaveLength(0);
  });

  it('answers 404 for a book that does not exist', async () => {
    expect((await request(app).delete('/api/books/nope/rating').set('x-test-user', 'reader-1')).status).toBe(404);
  });
});

describe('rating changes reach the Discover card', () => {
  const card = async () => (await request(app).get('/api/books/public')).body.books[0];

  it('updates the average and count when rated, changed and removed', async () => {
    addToLibrary('reader-2', 'b-1');
    expect(await card()).toMatchObject({ ratingAvg: null, ratingCount: 0 });

    await put('b-1', { rating: 5 });
    await put('b-1', { rating: 2 }, 'reader-2');
    expect(await card()).toMatchObject({ ratingAvg: 3.5, ratingCount: 2 });

    await put('b-1', { rating: 3 });
    expect(await card()).toMatchObject({ ratingAvg: 2.5, ratingCount: 2 });

    await request(app).delete('/api/books/b-1/rating').set('x-test-user', 'reader-2');
    expect(await card()).toMatchObject({ ratingAvg: 3, ratingCount: 1 });
  });
});

describe('GET /api/books/public/:bookId/reviews', () => {
  const seed = (bookId, userId, rating, review, updatedAt) => db.state.ratings.push({ book_id: bookId, user_id: userId, rating, review, updated_at: updatedAt });

  it('lists reviews newest first with the reviewer name, never an email or user id', async () => {
    seed('b-1', 'reader-1', 4, 'Older', '2026-11-01T10:00:00.000Z');
    seed('b-1', 'reader-2', 5, 'Newer', '2026-11-02T10:00:00.000Z');

    const res = await reviews('b-1');

    expect(res.status).toBe(200);
    expect(res.body.reviews).toEqual([
      { reviewer: 'Omar', rating: 5, review: 'Newer', updatedAt: '2026-11-02T10:00:00.000Z' },
      { reviewer: 'sara', rating: 4, review: 'Older', updatedAt: '2026-11-01T10:00:00.000Z' },
    ]);
    expect(JSON.stringify(res.body)).not.toMatch(/example\.com|reader-/);
    expect(res.body.pagination).toEqual({ page: 1, limit: 10, hasMore: false });
  });

  it('pages ten at a time and reports hasMore', async () => {
    for (let i = 1; i <= 12; i++) {
      seed('b-1', `u-${i}`, 3, `Review ${i}`, `2026-11-01T10:00:${String(i).padStart(2, '0')}.000Z`);
    }

    const first = await reviews('b-1');
    const second = await reviews('b-1', '?page=2');

    expect(first.body.reviews).toHaveLength(10);
    expect(first.body.reviews[0].review).toBe('Review 12');
    expect(first.body.pagination.hasMore).toBe(true);
    expect(second.body.reviews.map((r) => r.review)).toEqual(['Review 2', 'Review 1']);
    expect(second.body.pagination).toEqual({ page: 2, limit: 10, hasMore: false });
  });

  it('falls back to page 1 for a bad page value', async () => {
    seed('b-1', 'reader-2', 5, 'Hi', '2026-11-02T10:00:00.000Z');

    expect((await reviews('b-1', '?page=abc')).body.pagination.page).toBe(1);
  });

  it('is open to a signed-out caller, with mine null', async () => {
    seed('b-1', 'reader-2', 5, null, '2026-11-02T10:00:00.000Z');

    const res = await reviews('b-1');

    expect(res.status).toBe(200);
    expect(res.body.mine).toBeNull();
    expect(res.body.reviews[0]).toMatchObject({ rating: 5, review: null });
  });

  it('returns the signed-in caller\'s own rating as mine', async () => {
    seed('b-1', 'reader-1', 4, 'Mine', '2026-11-01T10:00:00.000Z');
    seed('b-1', 'reader-2', 5, 'Theirs', '2026-11-02T10:00:00.000Z');

    const res = await reviews('b-1', '', 'reader-1');

    expect(res.body.mine).toEqual({ rating: 4, review: 'Mine', updatedAt: '2026-11-01T10:00:00.000Z' });
  });

  it('gives mine as null when the caller has not rated', async () => {
    expect((await reviews('b-1', '', 'reader-1')).body.mine).toBeNull();
  });

  it('answers 404 for a private book and for a missing one', async () => {
    db.state.books.get('b-1').visibility = 'private';

    expect((await reviews('b-1')).status).toBe(404);
    expect((await reviews('nope')).status).toBe(404);
  });
});
