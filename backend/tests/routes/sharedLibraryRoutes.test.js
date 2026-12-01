jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
jest.mock('../../src/services/supabaseService', () => require('../helpers/fakeSupabase')());
jest.mock('../../src/middleware/authMiddleware', () => ({
  authenticateUser: (req, res, next) => {
    req.user = { id: req.headers['x-test-user'] || 'owner' };
    next();
  },
  optionalAuth: (req, res, next) => next(),
}));
jest.mock('../../src/services/llm', () => ({ extractionModel: () => 'test/model', ttsModel: () => 'test/tts', synthesize: jest.fn() }));
jest.mock('../../src/services/jobs/jobRunner', () => ({ wake: jest.fn() }));

const crypto = require('crypto');
const express = require('express');
const request = require('supertest');
const db = require('../../src/services/supabaseService');

const app = express();
app.use(express.json());
app.use('/api/books', require('../../src/routes/booksRoutes'));
app.use('/api/books', require('../../src/routes/segmentsRoutes'));
app.use('/api/books', require('../../src/routes/processingRoutes'));
app.use('/api/segments', require('../../src/routes/segmentAudioRoutes'));

const BOOK = 'b0000000-0000-4000-8000-000000000001';
const SEGMENT = '5e000000-0000-4000-8000-000000000001';
const sha = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');
const as = (user) => ({ get: (url) => request(app).get(url).set('x-test-user', user), post: (url, body = {}) => request(app).post(url).set('x-test-user', user).send(body) });

let notes;

beforeEach(() => {
  jest.clearAllMocks();
  require('../../src/config').audio.pagesAhead = 1;
  db.reset();
  db.state.profiles.set('owner', 'Alice Owner');
  db.state.profiles.set('emailer', 'bob@example.com');
  db.addBook({ id: BOOK, user_id: 'owner', title: 'Shared book', content_sha256: 'sha-1', visibility: 'public', category: 'history' });
  db.state.userBooks.push({ user_id: 'owner', book_id: BOOK, mode: null }, { user_id: 'reader', book_id: BOOK, mode: null });

  db.state.extractions.set('ext-1', { id: 'ext-1', content_sha256: 'sha-1', status: 'complete', pages_total: 2, finalized_through_page: 2, prompt_version: 2, model: 'test/model' });
  db.addSegment({ id: SEGMENT, extraction_id: 'ext-1', seq: 1, role: 'body', start_page: 1, end_page: 1, parts: [{ page: 1, chars: 9 }], text: 'paragraph', text_sha256: sha('paragraph'), char_count: 300 });

  // Notes are kept per user, like book_notes rows
  notes = [{ id: 'n1', user_id: 'reader', book_id: BOOK, content: 'my note' }];
  db.getBookNotes = jest.fn(async (userId, bookId) => notes.filter((n) => n.user_id === userId && n.book_id === bookId));
});

describe('GET /api/books/library', () => {
  it('marks the owner own books and labels a reader copy with the sharer name', async () => {
    const own = (await as('owner').get('/api/books/library')).body.books[0];
    expect(own).toMatchObject({ book_id: BOOK, isOwner: true, sharedBy: null });

    const shared = (await as('reader').get('/api/books/library')).body.books[0];
    expect(shared).toMatchObject({ book_id: BOOK, isOwner: false, sharedBy: 'Alice Owner' });
  });

  it('never publishes an email address as the sharer name', async () => {
    db.state.books.get(BOOK).user_id = 'emailer';

    const [item] = (await as('reader').get('/api/books/library')).body.books;
    expect(item.sharedBy).toBe('bob');
  });

  it('gives sharedBy null when the owner has no profile name', async () => {
    db.state.profiles.delete('owner');

    const [item] = (await as('reader').get('/api/books/library')).body.books;
    expect(item).toMatchObject({ isOwner: false, sharedBy: null });
  });
});

describe('text and audio of a shared book', () => {
  it('lets a reader of a public book get segments and listen', async () => {
    const segments = await as('reader').get(`/api/books/${BOOK}/segments`);
    expect(segments.status).toBe(200);
    expect(segments.body.segments).toHaveLength(1);

    const listen = await as('reader').post(`/api/books/${BOOK}/listen`, { fromSeq: 1 });
    expect(listen.status).toBe(200);
    expect(listen.body.items).toHaveLength(1);
  });

  it('refuses a user who does not have the book, public or not', async () => {
    for (const visibility of ['public', 'private']) {
      db.state.books.get(BOOK).visibility = visibility;
      for (const res of [
        await as('stranger').get(`/api/books/${BOOK}/segments`),
        await as('stranger').post(`/api/books/${BOOK}/listen`, {}),
        await as('stranger').post(`/api/books/${BOOK}/process`, {}),
        await as('stranger').get(`/api/segments/${SEGMENT}/audio`),
      ]) {
        expect(res.status).toBe(403);
        expect(res.body.error).toBe('FORBIDDEN');
      }
    }
    expect(db.state.jobs).toHaveLength(0);
  });

  describe('after the owner made the book private', () => {
    beforeEach(() => { db.state.books.get(BOOK).visibility = 'private'; });

    it('refuses the reader on segments, listen, listen/wait, process and clip audio with BOOK_PRIVATE', async () => {
      const wait = { segmentIds: [SEGMENT], voiceKey: 'a'.repeat(64) };
      for (const res of [
        await as('reader').get(`/api/books/${BOOK}/segments`),
        await as('reader').post(`/api/books/${BOOK}/listen`, { fromSeq: 1 }),
        await as('reader').post(`/api/books/${BOOK}/listen/wait`, wait),
        await as('reader').post(`/api/books/${BOOK}/process`, {}),
        await as('reader').get(`/api/segments/${SEGMENT}/audio`),
      ]) {
        expect(res.status).toBe(403);
        expect(res.body).toEqual({ error: 'BOOK_PRIVATE', message: 'The owner made this book private.' });
      }
      expect(db.state.jobs).toHaveLength(0);
      expect(db.state.segmentAudio).toHaveLength(0);
    });

    it('still lists the book and the reader notes', async () => {
      const library = await as('reader').get('/api/books/library');
      expect(library.body.books.map((b) => b.book_id)).toEqual([BOOK]);

      const res = await as('reader').get(`/api/books/${BOOK}/notes`);
      expect(res.status).toBe(200);
      expect(res.body.notes).toEqual([expect.objectContaining({ content: 'my note' })]);
    });

    it('keeps the book open for its owner', async () => {
      expect((await as('owner').get(`/api/books/${BOOK}/segments`)).status).toBe(200);
      expect((await as('owner').post(`/api/books/${BOOK}/listen`, { fromSeq: 1 })).status).toBe(200);
    });
  });
});

describe('DELETE /api/books/:bookId', () => {
  const remove = (user) => request(app).delete(`/api/books/${BOOK}`).set('x-test-user', user);

  it('a reader removing a shared book leaves it for the owner and on Discover', async () => {
    const res = await remove('reader');

    expect(res.body).toMatchObject({ success: true, removedFromLibrary: true, fullyDeleted: false });
    expect(db.state.books.has(BOOK)).toBe(true);
    expect(db.state.userBooks.map((u) => u.user_id)).toEqual(['owner']);
    expect((await request(app).get('/api/books/public')).body.books.map((b) => b.id)).toEqual([BOOK]);
    expect((await as('reader').get('/api/books/library')).body.books).toEqual([]);
  });

  it('the owner deleting the book leaves the reader a deleted card (unavailableBooksRoutes covers the details)', async () => {
    const res = await remove('owner');

    expect(res.body).toMatchObject({ fullyDeleted: false, tombstoned: true });
    expect(db.state.userBooks.map((u) => u.user_id)).toEqual(['reader']);
    expect((await as('reader').get('/api/books/library')).body.books[0].unavailable).toBe('deleted');
  });

  it('making the book private keeps it in the reader library', async () => {
    const res = await request(app).put(`/api/books/${BOOK}/sharing`).set('x-test-user', 'owner').send({ visibility: 'private' });

    expect(res.status).toBe(200);
    expect((await as('reader').get('/api/books/library')).body.books.map((b) => b.book_id)).toEqual([BOOK]);
  });
});
