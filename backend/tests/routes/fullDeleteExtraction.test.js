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

const express = require('express');
const request = require('supertest');
const db = require('../../src/services/supabaseService');

const app = express();
app.use(express.json());
app.use('/api/books', require('../../src/routes/booksRoutes'));

const BOOK = 'b0000000-0000-4000-8000-000000000001';
const TWIN = 'b0000000-0000-4000-8000-000000000002';
const remove = (user, id = BOOK) => request(app).delete(`/api/books/${id}`).set('x-test-user', user);

beforeEach(() => {
  jest.clearAllMocks();
  db.reset();
  db.addBook({ id: BOOK, user_id: 'owner', content_sha256: 'sha-1' });
  db.state.userBooks.push({ user_id: 'owner', book_id: BOOK, mode: null });
  db.state.extractions.set('ext-1', { id: 'ext-1', content_sha256: 'sha-1', source_book_id: BOOK, status: 'complete', prompt_version: 2, model: 'test/model' });
  db.addSegment({ id: 's1', extraction_id: 'ext-1', seq: 1, role: 'body', start_page: 1, end_page: 1, parts: [], text: 'text', text_sha256: 'text-a', char_count: 4 });
});

describe('an owner fully deleting a book', () => {
  it('re-points the extraction to a live book with the same content, so the cascade does not take it', async () => {
    db.addBook({ id: TWIN, user_id: 'someone', content_sha256: 'sha-1' });

    const res = await remove('owner');

    expect(res.body).toMatchObject({ fullyDeleted: true });
    expect(db.state.books.has(BOOK)).toBe(false);
    expect(db.state.extractions.get('ext-1').source_book_id).toBe(TWIN);
    expect(db.state.segments).toHaveLength(1);
  });

  it('does not hand the extraction to a twin that is deleted itself', async () => {
    db.addBook({ id: TWIN, user_id: 'someone', content_sha256: 'sha-1', deleted_at: '2026-11-01T10:00:00Z' });

    await remove('owner');

    expect(db.repointExtractionSource).not.toHaveBeenCalled();
    expect(db.state.extractions.size).toBe(0);
  });

  it('deletes the extraction with the book when no other book has the content', async () => {
    db.addBook({ id: TWIN, user_id: 'someone', content_sha256: 'sha-2' });

    await remove('owner');

    expect(db.state.extractions.size).toBe(0);
    expect(db.state.segments).toEqual([]);
  });

  it('leaves the extractions of other content alone', async () => {
    db.addBook({ id: TWIN, user_id: 'someone', content_sha256: 'sha-1' });
    db.state.extractions.set('ext-2', { id: 'ext-2', content_sha256: 'sha-2', source_book_id: TWIN, status: 'complete', prompt_version: 2, model: 'test/model' });

    await remove('owner');

    expect(db.state.extractions.get('ext-2').source_book_id).toBe(TWIN);
  });
});

describe('an owner deleting a book readers still hold', () => {
  it('re-points the extraction when a live twin keeps the content', async () => {
    db.state.userBooks.push({ user_id: 'reader', book_id: BOOK, mode: null });
    db.addBook({ id: TWIN, user_id: 'someone', content_sha256: 'sha-1' });

    const res = await remove('owner');

    expect(res.body.removed).toMatchObject({ contentKept: true });
    expect(db.state.extractions.get('ext-1').source_book_id).toBe(TWIN);
  });
});
