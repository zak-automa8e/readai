jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
jest.mock('../../src/services/supabaseService', () => require('../helpers/fakeSupabase')());
jest.mock('../../src/middleware/authMiddleware', () => ({
  authenticateUser: (req, res, next) => {
    req.user = { id: req.headers['x-test-user'] || 'reader-1' };
    next();
  },
}));

const express = require('express');
const request = require('supertest');
const db = require('../../src/services/supabaseService');

const app = express();
app.use(express.json());
app.use('/api/reading', require('../../src/routes/readingRoutes'));

const BOOK = 'b0000000-0000-4000-8000-000000000001';
const OTHER_BOOK = 'b0000000-0000-4000-8000-000000000002';
const START = Date.UTC(2026, 11, 1, 10, 0, 0);
let clock;
let nowSpy;

const advance = (seconds) => { clock += seconds * 1000; };
const ping = (body = {}, user = 'reader-1') => request(app)
  .post('/api/reading/heartbeat')
  .set('x-test-user', user)
  .send({ bookId: BOOK, mode: 'read', page: 1, ...body });
const sessions = () => db.state.readingSessions;

beforeEach(() => {
  jest.clearAllMocks();
  db.reset();
  db.state.readingSessions = [];
  clock = START;
  nowSpy = jest.spyOn(Date, 'now').mockImplementation(() => clock);
  db.addBook({ id: BOOK, user_id: 'reader-1' });
  db.addBook({ id: OTHER_BOOK, user_id: 'reader-1' });
});

afterEach(() => {
  nowSpy.mockRestore();
});

describe('POST /api/reading/heartbeat', () => {
  it('creates a session on the first ping and records the page', async () => {
    const res = await ping({ page: 4 });

    expect(res.status).toBe(200);
    expect(res.body.sessionId).toEqual(expect.any(String));
    expect(sessions()).toHaveLength(1);
    expect(sessions()[0]).toMatchObject({
      id: res.body.sessionId,
      user_id: 'reader-1',
      book_id: BOOK,
      mode: 'read',
      active_seconds: 0,
      first_page: 4,
      last_page: 4,
      started_at: new Date(START).toISOString(),
    });
  });

  it('adds the elapsed time to the same session and moves last_page, keeping first_page', async () => {
    const first = await ping({ page: 3 });
    advance(60);
    const second = await ping({ page: 5, sessionId: first.body.sessionId });

    expect(second.body.sessionId).toBe(first.body.sessionId);
    expect(sessions()).toHaveLength(1);
    expect(sessions()[0]).toMatchObject({ active_seconds: 60, first_page: 3, last_page: 5, last_seen_at: new Date(clock).toISOString() });
  });

  it('adds up across pings', async () => {
    const { body } = await ping();
    for (let i = 0; i < 5; i++) {
      advance(60);
      await ping({ sessionId: body.sessionId });
    }

    expect(sessions()).toHaveLength(1);
    expect(sessions()[0].active_seconds).toBe(300);
  });

  it('caps the credit of one ping at 75 seconds', async () => {
    const { body } = await ping();
    advance(300);
    await ping({ sessionId: body.sessionId });

    expect(sessions()).toHaveLength(1);
    expect(sessions()[0].active_seconds).toBe(75);
  });

  it('moves a resumed ping on without counting the idle pause, then counts normally again', async () => {
    const { body } = await ping({ page: 2 });
    advance(60);
    await ping({ page: 2, sessionId: body.sessionId });
    advance(300);
    const resumed = await ping({ page: 7, sessionId: body.sessionId, resumed: true });

    expect(resumed.body.sessionId).toBe(body.sessionId);
    expect(sessions()).toHaveLength(1);
    expect(sessions()[0]).toMatchObject({ active_seconds: 60, last_page: 7, last_seen_at: new Date(clock).toISOString() });

    advance(60);
    await ping({ page: 8, sessionId: body.sessionId });
    expect(sessions()[0]).toMatchObject({ active_seconds: 120, last_page: 8 });
  });

  it('ignores resumed on a first ping and on a ping that starts a new session', async () => {
    const first = await ping({ resumed: true });
    advance(601);
    const next = await ping({ sessionId: first.body.sessionId, resumed: true });

    expect(next.body.sessionId).not.toBe(first.body.sessionId);
    expect(sessions().map((s) => s.active_seconds)).toEqual([0, 0]);
  });

  it('still continues the session at exactly 10 minutes of silence', async () => {
    const { body } = await ping();
    advance(600);
    const res = await ping({ sessionId: body.sessionId });

    expect(res.body.sessionId).toBe(body.sessionId);
    expect(sessions()[0].active_seconds).toBe(75);
  });

  it('starts a new session after a gap of over 10 minutes', async () => {
    const first = await ping();
    advance(601);
    const second = await ping({ sessionId: first.body.sessionId });

    expect(second.body.sessionId).not.toBe(first.body.sessionId);
    expect(sessions()).toHaveLength(2);
    expect(sessions()[0].active_seconds).toBe(0);
    expect(sessions()[1].active_seconds).toBe(0);
  });

  it('starts a new session for another book', async () => {
    const first = await ping();
    advance(30);
    const second = await ping({ bookId: OTHER_BOOK, sessionId: first.body.sessionId });

    expect(second.body.sessionId).not.toBe(first.body.sessionId);
    expect(sessions().map((s) => s.book_id)).toEqual([BOOK, OTHER_BOOK]);
    expect(sessions()[0].active_seconds).toBe(0);
  });

  it('starts a new session for another mode', async () => {
    const first = await ping();
    advance(30);
    const second = await ping({ mode: 'listen', sessionId: first.body.sessionId });

    expect(second.body.sessionId).not.toBe(first.body.sessionId);
    expect(sessions().map((s) => s.mode)).toEqual(['read', 'listen']);
    expect(sessions()[0].active_seconds).toBe(0);
  });

  it("never touches another user's session", async () => {
    db.state.userBooks.push({ user_id: 'reader-2', book_id: BOOK });
    db.state.books.get(BOOK).visibility = 'public';
    const mine = await ping();
    advance(30);
    const theirs = await ping({ sessionId: mine.body.sessionId }, 'reader-2');

    expect(theirs.status).toBe(200);
    expect(theirs.body.sessionId).not.toBe(mine.body.sessionId);
    expect(sessions().find((s) => s.id === mine.body.sessionId).active_seconds).toBe(0);
    expect(sessions().find((s) => s.id === theirs.body.sessionId)).toMatchObject({ user_id: 'reader-2', active_seconds: 0 });
  });

  it.each([['an unknown uuid', 'c0000000-0000-4000-8000-0000000000ff'], ['a malformed id', 'not-a-uuid']])('starts a new session for %s', async (_label, sessionId) => {
    const res = await ping({ sessionId });

    expect(res.status).toBe(200);
    expect(res.body.sessionId).not.toBe(sessionId);
    expect(sessions()).toHaveLength(1);
  });

  it('re-reads once when another ping wins the race, then counts from its last_seen_at', async () => {
    const { body } = await ping();
    advance(60);
    db.advanceReadingSession.mockImplementationOnce(async () => {
      // The concurrent ping lands first
      Object.assign(sessions()[0], { active_seconds: 60, last_seen_at: new Date(clock).toISOString() });
      return null;
    });
    const res = await ping({ sessionId: body.sessionId });

    expect(res.body.sessionId).toBe(body.sessionId);
    expect(db.getReadingSession).toHaveBeenCalledTimes(2);
    expect(sessions()).toHaveLength(1);
    expect(sessions()[0].active_seconds).toBe(60);
  });

  it('leaves the stretch to the winner when the race is lost twice, without a new session', async () => {
    const { body } = await ping();
    advance(60);
    db.advanceReadingSession.mockImplementationOnce(async () => null).mockImplementationOnce(async () => null);
    const res = await ping({ sessionId: body.sessionId });

    expect(res.status).toBe(200);
    expect(res.body.sessionId).toBe(body.sessionId);
    expect(sessions()).toHaveLength(1);
    expect(db.advanceReadingSession).toHaveBeenCalledTimes(2);
  });

  describe('access', () => {
    const readerBook = (extra) => {
      db.addBook({ id: 'b-shared', user_id: 'owner-1', visibility: 'public', ...extra });
      return 'b-shared';
    };

    it('lets a reader with the public book in their library count time', async () => {
      const bookId = readerBook();
      db.state.userBooks.push({ user_id: 'reader-1', book_id: bookId });

      expect((await ping({ bookId })).status).toBe(200);
      expect(sessions()).toHaveLength(1);
    });

    it('refuses a reader without the book with 403 FORBIDDEN', async () => {
      const bookId = readerBook();
      const res = await ping({ bookId });

      expect(res.status).toBe(403);
      expect(res.body.error).toBe('FORBIDDEN');
      expect(sessions()).toHaveLength(0);
    });

    it('refuses an unknown book with 403 FORBIDDEN', async () => {
      const res = await ping({ bookId: 'b-missing' });

      expect(res.status).toBe(403);
      expect(res.body.error).toBe('FORBIDDEN');
    });

    it('refuses a book the owner made private with 403 BOOK_PRIVATE', async () => {
      const bookId = readerBook({ visibility: 'private' });
      db.state.userBooks.push({ user_id: 'reader-1', book_id: bookId });
      const res = await ping({ bookId });

      expect(res.status).toBe(403);
      expect(res.body.error).toBe('BOOK_PRIVATE');
      expect(sessions()).toHaveLength(0);
    });

    it('refuses a deleted book with 403 BOOK_DELETED, even for its owner', async () => {
      db.state.books.get(BOOK).deleted_at = '2026-11-30T00:00:00.000Z';
      const res = await ping();

      expect(res.status).toBe(403);
      expect(res.body.error).toBe('BOOK_DELETED');
      expect(sessions()).toHaveLength(0);
    });
  });

  describe('validation', () => {
    it.each([
      ['a missing bookId', { bookId: undefined }],
      ['a non-string bookId', { bookId: 12 }],
      ['an empty bookId', { bookId: '' }],
      ['a missing mode', { mode: undefined }],
      ['an unknown mode', { mode: 'skim' }],
      ['a missing page', { page: undefined }],
      ['page 0', { page: 0 }],
      ['a negative page', { page: -2 }],
      ['a fractional page', { page: 2.5 }],
      ['a string page', { page: '3' }],
      ['an absurd page', { page: 1000001 }],
      ['a string resumed', { resumed: 'true' }],
      ['a numeric resumed', { resumed: 1 }],
      ['a null resumed', { resumed: null }],
    ])('answers 400 for %s', async (_label, body) => {
      const res = await ping(body);

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('INVALID_HEARTBEAT');
      expect(sessions()).toHaveLength(0);
    });
  });
});
