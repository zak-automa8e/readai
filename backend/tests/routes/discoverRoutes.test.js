jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
jest.mock('../../src/services/supabaseService', () => require('../helpers/fakeSupabase')());
jest.mock('../../src/middleware/authMiddleware', () => ({
  authenticateUser: (req, res, next) => {
    req.user = { id: req.headers['x-test-user'] || 'user-1' };
    next();
  },
  // Signed out unless the test names a user
  optionalAuth: (req, res, next) => {
    req.user = req.headers['x-test-user'] ? { id: req.headers['x-test-user'] } : null;
    next();
  },
}));
jest.mock('../../src/services/jobs/jobRunner', () => ({ wake: jest.fn() }));

const express = require('express');
const request = require('supertest');
const db = require('../../src/services/supabaseService');
const { searchFilter, escapeLike } = require('../../src/utils/likeFilter');
const { parseListQuery } = require('../../src/services/discoverService');

const app = express();
app.use(express.json());
app.use('/api/books', require('../../src/routes/booksRoutes'));

const list = (query = '', user) => {
  const req = request(app).get(`/api/books/public${query}`);
  return user ? req.set('x-test-user', user) : req;
};

const addPublic = (id, extra = {}) => db.addBook({
  id,
  title: `Title ${id}`,
  visibility: 'public',
  category: 'history',
  mode: 'read',
  user_id: 'owner-1',
  shared_at: '2026-11-01T00:00:00.000Z',
  ...extra,
});

const rate = (bookId, ...ratings) => ratings.forEach((rating) => db.state.ratings.push({ book_id: bookId, rating }));

beforeEach(() => {
  jest.clearAllMocks();
  db.reset();
  db.state.profiles.set('owner-1', 'Amina');
});

describe('GET /api/books/public', () => {
  it('lists only public books, with exactly the spec fields, for a signed-out caller', async () => {
    addPublic('b-1', { author: 'A. Writer', description: 'About it', thumbnail_url: 'https://img.test/1.png', total_pages: 120, mode: 'listen' });
    db.addBook({ id: 'b-private', visibility: 'private' });

    const res = await list();

    expect(res.status).toBe(200);
    expect(res.body.books).toHaveLength(1);
    expect(res.body.books[0]).toEqual({
      id: 'b-1',
      title: 'Title b-1',
      author: 'A. Writer',
      description: 'About it',
      thumbnailUrl: 'https://img.test/1.png',
      totalPages: 120,
      category: 'history',
      mode: 'listen',
      sharedBy: 'Amina',
      sharedAt: '2026-11-01T00:00:00.000Z',
      ratingAvg: null,
      ratingCount: 0,
      inLibrary: false,
      narrator_name: null,
      narratorName: null,
    });
    expect(res.body.pagination).toEqual({ page: 1, limit: 20, hasMore: false });
  });

  it('does not require a completed processing status', async () => {
    addPublic('b-1', { processing_status: 'pending' });

    expect((await list()).body.books.map((b) => b.id)).toEqual(['b-1']);
  });

  it('marks inLibrary for the signed-in caller only', async () => {
    addPublic('b-1');
    addPublic('b-2');
    db.state.userBooks.push({ user_id: 'user-2', book_id: 'b-2' });

    const signedIn = (await list('', 'user-2')).body.books;
    const signedOut = (await list()).body.books;

    expect(Object.fromEntries(signedIn.map((b) => [b.id, b.inLibrary]))).toEqual({ 'b-1': false, 'b-2': true });
    expect(signedOut.every((b) => b.inLibrary === false)).toBe(true);
  });

  it('orders newest first by shared_at', async () => {
    addPublic('old', { shared_at: '2026-10-01T00:00:00.000Z' });
    addPublic('new', { shared_at: '2026-11-02T00:00:00.000Z' });

    expect((await list()).body.books.map((b) => b.id)).toEqual(['new', 'old']);
  });

  it('combines search over title, author and description with the category filter', async () => {
    addPublic('b-1', { title: 'Ottoman Letters', category: 'history' });
    addPublic('b-2', { title: 'Quiet', author: 'Ottoman Scholar', category: 'history' });
    addPublic('b-3', { title: 'Cooking', description: 'About the ottoman table', category: 'other' });
    addPublic('b-4', { title: 'Physics', category: 'science' });

    expect((await list('?search=ottoman')).body.books.map((b) => b.id).sort()).toEqual(['b-1', 'b-2', 'b-3']);
    expect((await list('?search=ottoman&category=history')).body.books.map((b) => b.id).sort()).toEqual(['b-1', 'b-2']);
  });

  it('ranks "top" by average, then count, with unrated books last', async () => {
    addPublic('unrated');
    addPublic('four-one', {}); rate('four-one', 4);
    addPublic('five-one', {}); rate('five-one', 5);
    addPublic('four-three', {}); rate('four-three', 4, 4, 4);

    const res = await list('?sort=top');

    expect(res.body.books.map((b) => b.id)).toEqual(['five-one', 'four-three', 'four-one', 'unrated']);
    expect(res.body.books[0]).toMatchObject({ ratingAvg: 5, ratingCount: 1 });
    expect(res.body.books[3]).toMatchObject({ ratingAvg: null, ratingCount: 0 });
  });

  it('pages, caps the limit at 50, and reports hasMore', async () => {
    for (let i = 1; i <= 5; i++) addPublic(`b-${i}`, { shared_at: `2026-11-0${i}T00:00:00.000Z` });

    const first = await list('?limit=2');
    const last = await list('?limit=2&page=3');

    expect(first.body.books.map((b) => b.id)).toEqual(['b-5', 'b-4']);
    expect(first.body.pagination).toEqual({ page: 1, limit: 2, hasMore: true });
    expect(last.body.books.map((b) => b.id)).toEqual(['b-1']);
    expect(last.body.pagination.hasMore).toBe(false);
    expect(db.listPublicBooks.mock.calls[0][0].limit).toBe(2);
    await list('?limit=500');
    expect(db.listPublicBooks.mock.calls[2][0].limit).toBe(50);
  });

  it('answers 500 with a code when the store fails', async () => {
    db.listPublicBooks.mockRejectedValueOnce(new Error('db down'));

    const res = await list();

    expect(res.status).toBe(500);
    expect(res.body.error).toBe('DISCOVER_FAILED');
  });
});

describe('GET /api/books/public/:bookId', () => {
  it('returns one public book with the same fields', async () => {
    addPublic('b-1');
    rate('b-1', 3, 4);
    db.state.userBooks.push({ user_id: 'user-2', book_id: 'b-1' });

    const res = await request(app).get('/api/books/public/b-1').set('x-test-user', 'user-2');

    expect(res.status).toBe(200);
    expect(res.body.book).toMatchObject({ id: 'b-1', sharedBy: 'Amina', ratingAvg: 3.5, ratingCount: 2, inLibrary: true });
  });

  it('gives 404 for a private or unknown book', async () => {
    db.addBook({ id: 'b-private', visibility: 'private' });

    expect((await request(app).get('/api/books/public/b-private')).status).toBe(404);
    expect((await request(app).get('/api/books/public/nope')).status).toBe(404);
  });
});

describe('search filter', () => {
  it('escapes LIKE wildcards and backslashes', () => {
    expect(escapeLike('100%_a\\b')).toBe('100\\%\\_a\\\\b');
  });

  it('quotes the pattern so a comma or parenthesis stays inside it', () => {
    expect(searchFilter('a,b)')).toBe('title.ilike."%a,b)%",author.ilike."%a,b)%",description.ilike."%a,b)%"');
  });

  it('escapes wildcard characters and quotes for both the LIKE and the quoted layer', () => {
    expect(searchFilter('5%_"x\\')).toBe([
      'title.ilike."%5\\\\%\\\\_\\"x\\\\\\\\%"',
      'author.ilike."%5\\\\%\\\\_\\"x\\\\\\\\%"',
      'description.ilike."%5\\\\%\\\\_\\"x\\\\\\\\%"',
    ].join(','));
  });

  it('bounds the query string', () => {
    expect(parseListQuery({ search: ` ${'x'.repeat(300)} `, category: 'cooking', sort: 'weird', page: '-2', limit: 'abc' })).toEqual({
      search: 'x'.repeat(100), category: null, sort: 'newest', page: 1, limit: 20,
    });
  });
});
