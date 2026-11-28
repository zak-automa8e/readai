jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
jest.mock('../../src/services/supabaseService', () => require('../helpers/fakeSupabase')());
jest.mock('../../src/middleware/authMiddleware', () => ({
  authenticateUser: (req, res, next) => {
    req.user = { id: req.headers['x-test-user'] || 'user-1' };
    next();
  },
  optionalAuth: (req, res, next) => next(),
}));
jest.mock('../../src/services/jobs/jobRunner', () => ({ wake: jest.fn() }));

const express = require('express');
const request = require('supertest');
const db = require('../../src/services/supabaseService');

const app = express();
app.use(express.json());
app.use('/api/books', require('../../src/routes/booksRoutes'));
app.use('/api/books', require('../../src/routes/processingRoutes'));

const BOOK = 'book-1';

beforeEach(() => {
  jest.clearAllMocks();
  db.reset();
  db.addBookToLibrary = jest.fn(async (userId, bookId) => {
    const row = { user_id: userId, book_id: bookId, mode: null };
    db.state.userBooks.push(row);
    return row;
  });
});

describe('PUT /api/books/:bookId/sharing', () => {
  const share = (body, user = 'user-1') => request(app).put(`/api/books/${BOOK}/sharing`).set('x-test-user', user).send(body);
  const publish = { visibility: 'public', category: 'history', rightsConfirmed: true };

  it('lets the owner make a book public with a category and the rights confirmation', async () => {
    db.addBook({ id: BOOK, visibility: 'private' });

    const res = await share(publish);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, visibility: 'public', category: 'history' });
    expect(res.body.sharedAt).toBeTruthy();
    expect(res.body.rightsConfirmedAt).toBeTruthy();
    expect(db.state.books.get(BOOK)).toMatchObject({ visibility: 'public', category: 'history' });
  });

  it.each([
    ['no category', { visibility: 'public', rightsConfirmed: true }, 'CATEGORY_REQUIRED'],
    ['an unknown category', { visibility: 'public', category: 'cooking', rightsConfirmed: true }, 'INVALID_CATEGORY'],
    ['no rights confirmation', { visibility: 'public', category: 'history' }, 'RIGHTS_REQUIRED'],
    ['rights confirmed as a string', { visibility: 'public', category: 'history', rightsConfirmed: 'true' }, 'RIGHTS_REQUIRED'],
    ['an unknown visibility', { visibility: 'friends' }, 'INVALID_VISIBILITY'],
  ])('refuses %s with 400 and changes nothing', async (_name, body, code) => {
    db.addBook({ id: BOOK, visibility: 'private' });

    const res = await share(body);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe(code);
    expect(db.updateBook).not.toHaveBeenCalled();
    expect(db.state.books.get(BOOK).visibility).toBe('private');
  });

  it('gives a non-owner 403 and an unknown book 404', async () => {
    db.addBook({ id: BOOK, visibility: 'private' });

    expect((await share(publish, 'user-2')).status).toBe(403);
    expect(db.state.books.get(BOOK).visibility).toBe('private');
    expect((await request(app).put('/api/books/nope/sharing').send(publish)).status).toBe(404);
  });

  it('keeps the category and timestamps when going private', async () => {
    db.addBook({ id: BOOK, visibility: 'private' });
    const first = (await share(publish)).body;

    const res = await share({ visibility: 'private' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ visibility: 'private', category: 'history', sharedAt: first.sharedAt, rightsConfirmedAt: first.rightsConfirmedAt });
  });

  it('sets shared_at only the first time and rights_confirmed_at each time', async () => {
    db.addBook({ id: BOOK, visibility: 'private' });
    const first = (await share(publish)).body;
    await share({ visibility: 'private' });
    await new Promise((resolve) => setTimeout(resolve, 5));

    const again = (await share({ ...publish, category: 'science' })).body;

    expect(again.sharedAt).toBe(first.sharedAt);
    expect(again.rightsConfirmedAt).not.toBe(first.rightsConfirmedAt);
    expect(again.category).toBe('science');
  });
});

describe('POST /api/books/:bookId/add-to-library', () => {
  const add = (user) => request(app).post(`/api/books/${BOOK}/add-to-library`).set('x-test-user', user).send({});

  it("refuses someone else's private book", async () => {
    db.addBook({ id: BOOK, visibility: 'private' });

    expect((await add('user-2')).status).toBe(403);
    expect(db.addBookToLibrary).not.toHaveBeenCalled();
  });

  it('accepts a public book and the caller\'s own private one', async () => {
    db.addBook({ id: BOOK, visibility: 'public' });
    expect((await add('user-2')).status).toBe(201);

    db.addBook({ id: BOOK, visibility: 'private' });
    expect((await add('user-1')).status).toBe(201);
  });

  it('gives an unknown book 404', async () => {
    expect((await add('user-2')).status).toBe(404);
  });
});

describe('PUT /api/books/:bookId/mode, owner rule (spec O14)', () => {
  const setMode = (mode, user = 'user-1') => request(app).put(`/api/books/${BOOK}/mode`).set('x-test-user', user).send({ mode });

  it('changes the book itself while the owner is its only reader', async () => {
    db.addBook({ id: BOOK, mode: 'read', visibility: 'private' });
    db.state.userBooks.push({ user_id: 'user-1', book_id: BOOK, mode: null });

    await setMode('listen');

    expect(db.state.books.get(BOOK).mode).toBe('listen');
  });

  it("changes only the owner's own mode once another reader has the book, even after it went private again", async () => {
    db.addBook({ id: BOOK, mode: 'read', visibility: 'private' });
    db.state.userBooks.push({ user_id: 'user-1', book_id: BOOK, mode: null }, { user_id: 'user-2', book_id: BOOK, mode: null });

    await setMode('listen');

    expect(db.state.books.get(BOOK).mode).toBe('read');
    expect(db.state.userBooks.map((u) => u.mode)).toEqual(['listen', null]);
  });
});
