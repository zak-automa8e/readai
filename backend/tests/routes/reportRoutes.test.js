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
const logger = require('../../src/utils/logger');

const app = express();
app.use(express.json());
app.use('/api/books', require('../../src/routes/booksRoutes'));

const report = (bookId, body, user = 'reader-1') => request(app).post(`/api/books/${bookId}/report`).set('x-test-user', user).send(body);

beforeEach(() => {
  jest.clearAllMocks();
  db.reset();
  db.addBook({ id: 'b-1', title: 'Public', visibility: 'public', category: 'history', user_id: 'owner-1' });
  db.addBook({ id: 'b-private', title: 'Private', visibility: 'private', user_id: 'owner-1' });
});

describe('POST /api/books/:bookId/report', () => {
  it.each(['copyright', 'inappropriate', 'broken', 'other'])('stores a %s report', async (reason) => {
    const res = await report('b-1', { reason, note: '  Looks wrong.  ' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true });
    expect(db.state.reports).toEqual([{ book_id: 'b-1', reporter_id: 'reader-1', reason, note: 'Looks wrong.' }]);
  });

  it('stores the note as null when it is missing or blank', async () => {
    await report('b-1', { reason: 'broken' });
    await report('b-1', { reason: 'broken', note: '   ' }, 'reader-2');

    expect(db.state.reports.map((r) => r.note)).toEqual([null, null]);
  });

  it('keeps one report per reader per book: a second one updates the first', async () => {
    await report('b-1', { reason: 'broken', note: 'Pages missing' });
    const res = await report('b-1', { reason: 'copyright' });

    expect(res.status).toBe(200);
    expect(db.state.reports).toEqual([{ book_id: 'b-1', reporter_id: 'reader-1', reason: 'copyright', note: null }]);
  });

  it('keeps a separate report for each reader', async () => {
    await report('b-1', { reason: 'broken' });
    await report('b-1', { reason: 'other' }, 'reader-2');

    expect(db.state.reports).toHaveLength(2);
  });

  it('logs a warning with the book and reason only, never the note or the reporter', async () => {
    await report('b-1', { reason: 'copyright', note: 'secret note text' });

    expect(logger.warn).toHaveBeenCalledTimes(1);
    const logged = JSON.stringify(logger.warn.mock.calls[0]);
    expect(logged).toContain('b-1');
    expect(logged).toContain('copyright');
    expect(logged).not.toContain('secret note text');
    expect(logged).not.toContain('reader-1');
  });

  it('accepts a note of exactly 500 characters and rejects 501', async () => {
    expect((await report('b-1', { reason: 'other', note: 'a'.repeat(500) })).status).toBe(200);

    const res = await report('b-1', { reason: 'other', note: 'a'.repeat(501) }, 'reader-2');
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('INVALID_NOTE');
  });

  it('rejects a note that is not text with 400', async () => {
    expect((await report('b-1', { reason: 'other', note: 5 })).body.error).toBe('INVALID_NOTE');
  });

  it.each([['spam'], [''], [null], [undefined], [7]])('rejects reason %p with 400', async (reason) => {
    const res = await report('b-1', { reason });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('INVALID_REASON');
    expect(db.state.reports).toHaveLength(0);
  });

  it('answers 404 for a private book and for a missing one', async () => {
    expect((await report('b-private', { reason: 'broken' })).status).toBe(404);
    expect((await report('nope', { reason: 'broken' })).status).toBe(404);
    expect(db.state.reports).toHaveLength(0);
  });

  it('refuses the owner reporting their own book with 403', async () => {
    const res = await report('b-1', { reason: 'broken' }, 'owner-1');

    expect(res.status).toBe(403);
    expect(res.body.error).toBe('OWNER_CANNOT_REPORT');
    expect(db.state.reports).toHaveLength(0);
  });
});
