jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
jest.mock('../../src/services/supabaseService', () => require('../helpers/fakeSupabase')());
jest.mock('../../src/middleware/authMiddleware', () => ({
  authenticateUser: (req, res, next) => {
    req.user = { id: req.headers['x-test-user'] || 'owner' };
    next();
  },
  optionalAuth: (req, res, next) => {
    req.user = req.headers['x-test-user'] ? { id: req.headers['x-test-user'] } : null;
    next();
  },
}));
jest.mock('../../src/services/llm', () => ({ extractionModel: () => 'test/model', ttsModel: () => 'test/tts', synthesize: jest.fn() }));
jest.mock('../../src/services/jobs/jobRunner', () => ({ wake: jest.fn() }));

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
const OTHER_BOOK = 'b0000000-0000-4000-8000-000000000002';
const SEGMENT = '5e000000-0000-4000-8000-000000000001';
const VOICE = 'v'.repeat(64);
const clipUrl = (hash) => `https://public.test/storage/v1/object/public/readai-media/segment-audio/${VOICE}/${hash}.wav`;

const as = (user) => ({
  get: (url) => request(app).get(url).set('x-test-user', user),
  post: (url, body = {}) => request(app).post(url).set('x-test-user', user).send(body),
  put: (url, body = {}) => request(app).put(url).set('x-test-user', user).send(body),
  del: (url) => request(app).delete(url).set('x-test-user', user),
});

const addClip = (hash) => db.state.segmentAudio.push({
  id: `sa-${hash}`, text_sha256: hash, voice_snapshot_sha256: VOICE, status: 'ready', audio_url: clipUrl(hash), duration_seconds: 1,
});

beforeEach(() => {
  jest.clearAllMocks();
  require('../../src/config').audio.pagesAhead = 1;
  db.reset();
  db.state.profiles.set('owner', 'Alice Owner');
  db.addBook({
    id: BOOK, user_id: 'owner', title: 'Shared book', author: 'An Author', thumbnail_url: 'https://public.test/cover.jpg',
    content_sha256: 'sha-1', pdf_path: 'pdfs/owner/x/book.pdf', pdf_url: null, visibility: 'public', category: 'history',
  });
  db.state.userBooks.push({ user_id: 'owner', book_id: BOOK, mode: null }, { user_id: 'reader', book_id: BOOK, mode: null });

  db.state.extractions.set('ext-1', { id: 'ext-1', content_sha256: 'sha-1', status: 'complete', pages_total: 2, finalized_through_page: 2, prompt_version: 2, model: 'test/model' });
  db.addSegment({ id: SEGMENT, extraction_id: 'ext-1', seq: 1, role: 'body', start_page: 1, end_page: 1, parts: [{ page: 1, chars: 9 }], text: 'paragraph', text_sha256: 'text-a', char_count: 300 });
  db.addSegment({ extraction_id: 'ext-1', seq: 2, role: 'body', start_page: 2, end_page: 2, parts: [{ page: 2, chars: 9 }], text: 'second', text_sha256: 'text-b', char_count: 300 });
  addClip('text-a');
  addClip('text-b');
  db.state.pageTexts.set('page-1', { page_id: 'page-1', extraction_id: 'ext-1' });
});

describe('the owner deletes a book', () => {
  it('deletes it fully when nobody else has it', async () => {
    db.state.userBooks = db.state.userBooks.filter((u) => u.user_id === 'owner');

    const res = await as('owner').del(`/api/books/${BOOK}`);

    expect(res.body).toMatchObject({ success: true, removedFromLibrary: true, fullyDeleted: true, tombstoned: false });
    expect(db.state.books.has(BOOK)).toBe(false);
    expect(db.state.userBooks).toEqual([]);
    expect(db.removeFiles).not.toHaveBeenCalled();
  });

  describe('when a reader has it', () => {
    it('flags the book, drops the owner row and keeps the reader row, title, author and cover', async () => {
      const res = await as('owner').del(`/api/books/${BOOK}`);

      expect(res.body).toMatchObject({ success: true, removedFromLibrary: true, fullyDeleted: false, tombstoned: true });
      expect(db.state.userBooks.map((u) => u.user_id)).toEqual(['reader']);
      expect(db.state.books.get(BOOK)).toMatchObject({
        title: 'Shared book',
        author: 'An Author',
        thumbnail_url: 'https://public.test/cover.jpg',
        visibility: 'private',
        pdf_path: null,
        pdf_url: null,
        deleted_at: expect.any(String),
      });
    });

    it('removes the PDF, the extraction with its text, and the paragraph clips', async () => {
      const res = await as('owner').del(`/api/books/${BOOK}`);

      expect(db.removeFiles).toHaveBeenCalledWith('readai-pdfs', ['pdfs/owner/x/book.pdf']);
      expect(db.removeFiles).toHaveBeenCalledWith('readai-media', [
        `segment-audio/${VOICE}/text-a.wav`,
        `segment-audio/${VOICE}/text-b.wav`,
      ]);
      expect(db.state.extractions.size).toBe(0);
      expect(db.state.segments).toEqual([]);
      expect(db.state.pageTexts.size).toBe(0);
      expect(db.state.segmentAudio).toEqual([]);
      expect(res.body.removed).toEqual({
        pdf: 'readai-pdfs/pdfs/owner/x/book.pdf',
        extractions: 1,
        clipRows: 2,
        clipFiles: 2,
        contentKept: false,
      });
    });

    it('removes a PDF that still sits in the old public bucket', async () => {
      Object.assign(db.state.books.get(BOOK), {
        pdf_path: null,
        pdf_url: 'https://x.supabase.co/storage/v1/object/public/readai-media/pdfs/owner/old.pdf',
      });

      await as('owner').del(`/api/books/${BOOK}`);

      expect(db.removeFiles).toHaveBeenCalledWith('readai-media', ['pdfs/owner/old.pdf']);
      expect(db.state.books.get(BOOK).pdf_url).toBeNull();
    });

    it('does not touch the storage for an external link', async () => {
      Object.assign(db.state.books.get(BOOK), { pdf_path: null, pdf_url: 'https://example.test/book.pdf' });

      const res = await as('owner').del(`/api/books/${BOOK}`);

      expect(res.body.removed.pdf).toBeNull();
      expect(db.removeFiles).not.toHaveBeenCalledWith('readai-pdfs', expect.anything());
      expect(db.state.books.get(BOOK).pdf_url).toBeNull();
    });

    it('keeps a clip that a paragraph of another extraction also uses', async () => {
      db.addBook({ id: OTHER_BOOK, user_id: 'someone', content_sha256: 'sha-2' });
      db.state.extractions.set('ext-2', { id: 'ext-2', content_sha256: 'sha-2', status: 'complete', prompt_version: 2, model: 'test/model' });
      db.addSegment({ extraction_id: 'ext-2', seq: 1, role: 'body', start_page: 1, end_page: 1, parts: [], text: 'paragraph', text_sha256: 'text-a', char_count: 9 });

      await as('owner').del(`/api/books/${BOOK}`);

      expect(db.state.segmentAudio.map((r) => r.text_sha256)).toEqual(['text-a']);
      expect(db.removeFiles).toHaveBeenCalledWith('readai-media', [`segment-audio/${VOICE}/text-b.wav`]);
      expect(db.state.extractions.has('ext-2')).toBe(true);
    });

    it('keeps the extraction and clips while another book that is not deleted has the same PDF content', async () => {
      db.addBook({ id: OTHER_BOOK, user_id: 'someone', content_sha256: 'sha-1' });

      const res = await as('owner').del(`/api/books/${BOOK}`);

      expect(res.body.removed).toMatchObject({ extractions: 0, clipFiles: 0, contentKept: true });
      expect(db.state.extractions.has('ext-1')).toBe(true);
      expect(db.state.segmentAudio).toHaveLength(2);
      expect(db.removeFiles).toHaveBeenCalledTimes(1); // the PDF only
    });

    it('leaves the book untouched when removing the content fails, so the owner can retry', async () => {
      db.removeFiles.mockRejectedValueOnce(new Error('storage down'));

      const res = await as('owner').del(`/api/books/${BOOK}`);

      expect(res.status).toBe(500);
      expect(db.state.books.get(BOOK).deleted_at).toBeUndefined();
      expect(db.state.userBooks.map((u) => u.user_id).sort()).toEqual(['owner', 'reader']);
    });
  });

  it('a reader removing a deleted card only drops their own row', async () => {
    await as('owner').del(`/api/books/${BOOK}`);

    const res = await as('reader').del(`/api/books/${BOOK}`);

    expect(res.body).toMatchObject({ removedFromLibrary: true, fullyDeleted: false });
    expect(db.state.userBooks).toEqual([]);
    expect(db.state.books.has(BOOK)).toBe(true);
  });
});

describe('library items of a reader', () => {
  const itemFor = async (user) => (await as(user).get('/api/books/library')).body.books[0];

  it('are available while the book is public, and for the owner whatever its state', async () => {
    expect((await itemFor('reader')).unavailable).toBeNull();
    expect((await itemFor('owner')).unavailable).toBeNull();

    db.state.books.get(BOOK).visibility = 'private';
    expect((await itemFor('owner')).unavailable).toBeNull();
  });

  it("say 'private' once the owner makes the book private", async () => {
    db.state.books.get(BOOK).visibility = 'private';

    expect(await itemFor('reader')).toMatchObject({ isOwner: false, unavailable: 'private' });
  });

  it("say 'deleted' once the owner deletes it, and the owner no longer lists it", async () => {
    await as('owner').del(`/api/books/${BOOK}`);

    expect(await itemFor('reader')).toMatchObject({ isOwner: false, sharedBy: 'Alice Owner', unavailable: 'deleted' });
    expect((await as('owner').get('/api/books/library')).body.books).toEqual([]);
  });

  it('become available again when the owner makes a private book public', async () => {
    await as('owner').put(`/api/books/${BOOK}/sharing`, { visibility: 'private' });
    expect((await itemFor('reader')).unavailable).toBe('private');

    const res = await as('owner').put(`/api/books/${BOOK}/sharing`, { visibility: 'public', category: 'history', rightsConfirmed: true });

    expect(res.status).toBe(200);
    expect((await itemFor('reader')).unavailable).toBeNull();
    expect((await as('reader').get(`/api/books/${BOOK}/segments`)).status).toBe(200);
  });
});

describe('a deleted book', () => {
  const DELETED = { error: 'BOOK_DELETED', message: 'The uploader deleted this book.' };

  // Flagged only, so the extraction is still there: the refusal comes from the access check
  beforeEach(() => { Object.assign(db.state.books.get(BOOK), { deleted_at: '2026-11-29T00:00:00.000Z', visibility: 'private' }); });

  it('refuses every content endpoint with BOOK_DELETED, for the reader and for the uploader', async () => {
    for (const user of ['reader', 'owner']) {
      for (const res of [
        await as(user).get(`/api/books/${BOOK}/segments`),
        await as(user).post(`/api/books/${BOOK}/listen`, { fromSeq: 1 }),
        await as(user).post(`/api/books/${BOOK}/listen/wait`, { segmentIds: [SEGMENT], voiceKey: 'a'.repeat(64) }),
        await as(user).post(`/api/books/${BOOK}/process`, {}),
        await as(user).get(`/api/books/${BOOK}/processing`),
        await as(user).put(`/api/books/${BOOK}/mode`, { mode: 'read' }),
        await as(user).get(`/api/books/${BOOK}/pdf`),
        await as(user).get(`/api/segments/${SEGMENT}/audio?bookId=${BOOK}`),
      ]) {
        expect(res.status).toBe(403);
        expect(res.body).toEqual(DELETED);
      }
    }
    expect(db.state.jobs).toHaveLength(0);
    expect(db.createSignedUrl).not.toHaveBeenCalled();
  });

  it('is not on Discover, in the list or in the detail', async () => {
    db.state.books.get(BOOK).visibility = 'public'; // even if the flag and the visibility disagreed

    expect((await request(app).get('/api/books/public')).body.books).toEqual([]);
    expect((await request(app).get(`/api/books/public/${BOOK}`)).status).toBe(404);
  });

  it('cannot be rated, reported or added to a library (404)', async () => {
    db.state.books.get(BOOK).visibility = 'public';
    db.state.userBooks = db.state.userBooks.filter((u) => u.user_id === 'reader');

    expect((await as('reader').put(`/api/books/${BOOK}/rating`, { rating: 4 })).status).toBe(404);
    expect((await as('reader').del(`/api/books/${BOOK}/rating`)).status).toBe(404);
    expect((await as('reader').post(`/api/books/${BOOK}/report`, { reason: 'broken' })).status).toBe(404);
    expect((await as('stranger').post(`/api/books/${BOOK}/add-to-library`)).status).toBe(404);
    expect(db.state.ratings).toHaveLength(0);
    expect(db.state.reports).toHaveLength(0);
    expect(db.state.userBooks.map((u) => u.user_id)).toEqual(['reader']);
  });

  it('cannot be shared again by its uploader', async () => {
    const res = await as('owner').put(`/api/books/${BOOK}/sharing`, { visibility: 'public', category: 'history', rightsConfirmed: true });

    expect(res.status).toBe(404);
    expect(db.state.books.get(BOOK).visibility).toBe('private');
  });

  it('does not count as the uploader own copy of the same PDF, so a re-upload still resolves to the new book', async () => {
    db.addBook({ id: OTHER_BOOK, user_id: 'owner', content_sha256: 'sha-1' });

    expect((await db.findAccessibleBookByContent('owner', 'sha-1')).id).toBe(OTHER_BOOK);
    expect(await db.findAccessibleBookByContent('reader', 'sha-1')).toBeNull();
  });
});
