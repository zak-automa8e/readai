jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
jest.mock('../../src/services/supabaseService', () => require('../helpers/fakeSupabase')());
jest.mock('../../src/middleware/authMiddleware', () => ({
  authenticateUser: (req, res, next) => {
    req.user = { id: req.headers['x-test-user'] || 'owner-1' };
    next();
  },
  optionalAuth: (req, res, next) => {
    req.user = req.headers['x-test-user'] ? { id: req.headers['x-test-user'] } : null;
    next();
  },
}));
jest.mock('../../src/services/llm', () => ({ extractionModel: () => 'test/model', ttsModel: () => 'test/tts', synthesize: jest.fn() }));
jest.mock('../../src/services/jobs/jobRunner', () => ({ wake: jest.fn() }));

const crypto = require('crypto');
const express = require('express');
const request = require('supertest');
const db = require('../../src/services/supabaseService');
const { recipe } = require('../../src/services/extraction/extractionService');
const { snapshotHash } = require('../../src/services/audio/segmentAudioService');

const app = express();
app.use(express.json());
app.use('/api/books', require('../../src/routes/booksRoutes'));
app.use('/api/books', require('../../src/routes/segmentsRoutes'));

const sha = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');
const BOOK = 'b0000000-0000-4000-8000-000000000001';
const NARRATOR = { model: 'test/tts', base_voice: 'Zephyr', instructions: 'private persona prompt' };
const OTHER = { model: 'test/tts', base_voice: 'Puck', instructions: null };

const record = (page, voice = NARRATOR, status = 'ready') => db.state.segmentAudio.push({
  id: `sa-${db.state.segmentAudio.length}`,
  text_sha256: sha(`page ${page}`),
  voice_snapshot_sha256: snapshotHash(voice),
  status,
  duration_seconds: 60,
});

const coverage = (user = 'owner-1') => request(app).get(`/api/books/${BOOK}/coverage`).set('x-test-user', user);
const discover = () => request(app).get('/api/books/public');

beforeEach(() => {
  jest.clearAllMocks();
  db.reset();
  db.addBook({ id: BOOK, user_id: 'owner-1', content_sha256: 'sha-1', visibility: 'public', narrator_voice: NARRATOR, narrator_name: 'Sage' });
  db.state.userBooks.push({ user_id: 'reader-1', book_id: BOOK });
  const extraction = { id: 'ext-1', content_sha256: 'sha-1', status: 'complete', prompt_version: recipe().promptVersion, model: 'test/model' };
  db.state.extractions.set(extraction.id, extraction);
  db.addPages(BOOK, 8);
  for (let page = 1; page <= 8; page++) {
    db.landPage(extraction, BOOK, page, { blocks: [] });
    db.addSegment({ extraction_id: extraction.id, seq: page, start_page: page, end_page: page, text_sha256: sha(`page ${page}`), char_count: 100 });
  }
});

describe('GET /api/books/:bookId/coverage', () => {
  it('counts only ready clips in the narrator voice', async () => {
    [2, 3, 6].forEach((page) => record(page));
    record(4, OTHER);
    record(5, NARRATOR, 'pending');
    record(7, NARRATOR, 'failed');

    const res = await coverage('reader-1');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ pages: [2, 3, 6], ranges: [[2, 3], [6, 6]], seconds: 180 });
  });

  it('follows the reader\'s own skipped pages', async () => {
    [1, 2, 4].forEach((page) => record(page));
    db.state.skipOverrides.push({ user_id: 'reader-1', book_id: BOOK, page_number: 3, skip: true });

    expect((await coverage('reader-1')).body.ranges).toEqual([[1, 4]]);
    expect((await coverage('owner-1')).body.ranges).toEqual([[1, 2], [4, 4]]);
  });

  it('is empty without a narrator', async () => {
    record(1);
    db.state.books.get(BOOK).narrator_voice = null;

    expect((await coverage()).body).toEqual({ pages: [], ranges: [], seconds: 0 });
  });

  it('refuses a stranger, and a reader of a book made private', async () => {
    record(1);
    expect((await coverage('stranger')).status).toBe(403);
    db.state.books.get(BOOK).visibility = 'private';
    const res = await coverage('reader-1');
    expect(res.status).toBe(403);
    expect(res.body).not.toHaveProperty('pages');
  });

  it('creates no job, clip or usage', async () => {
    record(1);
    await coverage('reader-1');
    await discover();

    expect(db.state.jobs).toHaveLength(0);
    expect(db.state.segmentAudio).toHaveLength(1);
    expect(db.state.listenUsage).toHaveLength(0);
    expect(db.recordClipListen).not.toHaveBeenCalled();
    expect(db.enqueueJobs).not.toHaveBeenCalled();
  });
});

describe('Discover coverage', () => {
  it('adds the recorded pages to the list and the book, without the voice', async () => {
    [2, 3].forEach((page) => record(page));

    const list = await discover();
    const one = await request(app).get(`/api/books/public/${BOOK}`);

    expect(list.body.books[0].audio).toEqual({ ranges: [[2, 3]], seconds: 120 });
    expect(one.body.book.audio).toEqual({ ranges: [[2, 3]], seconds: 120 });
    expect(list.body.books[0].narratorName).toBe('Sage');
    expect(JSON.stringify([list.body, one.body])).not.toMatch(/private persona prompt|narrator_voice/);
  });

  it('has no audio field for another voice\'s clips or a book without a narrator', async () => {
    record(1, OTHER);
    expect((await discover()).body.books[0]).not.toHaveProperty('audio');

    record(2);
    db.state.books.get(BOOK).narrator_voice = null;
    expect((await discover()).body.books[0]).not.toHaveProperty('audio');
  });

  it('asks once for all the books listed', async () => {
    record(1);
    db.addBook({ id: 'b-2', user_id: 'owner-1', content_sha256: 'sha-1', visibility: 'public', narrator_voice: NARRATOR });

    const res = await discover();

    expect(res.body.books.map((b) => b.audio?.ranges)).toEqual([[[1, 1]], [[1, 1]]]);
    for (const read of [db.getNarratedBooks, db.getReadyClips, db.getLiveExtractions, db.getCoverageSegments, db.getCoveragePages]) {
      expect(read).toHaveBeenCalledTimes(1);
    }
  });

  it('still lists the books when coverage cannot be read', async () => {
    db.getNarratedBooks.mockRejectedValueOnce(new Error('down'));
    const res = await discover();
    expect(res.status).toBe(200);
    expect(res.body.books).toHaveLength(1);
  });
});
