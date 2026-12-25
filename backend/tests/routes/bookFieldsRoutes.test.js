jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
jest.mock('../../src/services/supabaseService', () => ({
  createBook: jest.fn(async (userId, data) => ({ id: 'book-1', user_id: userId, ...data })),
  addBookToLibrary: jest.fn(async () => ({})),
  updateBook: jest.fn(async () => ({})),
  getBookById: jest.fn(),
  uploadFile: jest.fn(async () => ({})),
  saveAudioFile: jest.fn(async () => 'https://media/new.wav'),
  adminClient: { from: jest.fn() },
}));
jest.mock('../../src/services/thumbnailService', () => ({
  generateFromBuffer: jest.fn(async () => 'https://media/cover.png'),
}));
jest.mock('../../src/services/extraction/pageRenderer', () => ({ pageCountOfBuffer: jest.fn(async () => 42) }));
jest.mock('../../src/middleware/authMiddleware', () => ({
  authenticateUser: (req, res, next) => {
    req.user = { id: 'user-1' };
    next();
  },
  optionalAuth: (req, res, next) => next(),
}));

const express = require('express');
const request = require('supertest');
const db = require('../../src/services/supabaseService');
const pageRenderer = require('../../src/services/extraction/pageRenderer');

const app = express();
app.use(express.json());
app.use('/api/books', require('../../src/routes/booksRoutes'));
app.use('/api/voice-personas', require('../../src/routes/voicePersonaRoutes'));

let written;
beforeEach(() => {
  jest.clearAllMocks();
  const query = {
    update: jest.fn((row) => { written = row; return query; }),
    insert: jest.fn((row) => { written = row; return query; }),
    eq: jest.fn(() => query),
    select: jest.fn(() => query),
    single: jest.fn(async () => ({ data: written, error: null })),
  };
  db.adminClient.from.mockReturnValue(query);
});

describe('page count at add time', () => {
  const upload = () => request(app).post('/api/books/upload').field('title', 'T')
    .attach('pdf', Buffer.from('%PDF'), { filename: 'a.pdf', contentType: 'application/pdf' });

  it('stores it for an uploaded PDF', async () => {
    const res = await upload();
    expect(res.status).toBe(201);
    expect(res.body.book.total_pages).toBe(42);
    expect(db.createBook.mock.calls[0][1].total_pages).toBe(42);
  });

  it('still adds a PDF that cannot be counted', async () => {
    pageRenderer.pageCountOfBuffer.mockRejectedValueOnce(new Error('broken'));
    const res = await upload();
    expect(res.status).toBe(201);
    expect(res.body.book.total_pages).toBeNull();
  });
});

describe('no URL from the client', () => {
  const urls = { pdf_url: 'http://169.254.169.254/a.pdf', pdf_path: 'other/a.pdf', thumbnail_url: 'http://127.0.0.1/a.png' };

  it('has no add-by-link route', async () => {
    await request(app).post('/api/books').send({ title: 'T', pdf_source: 'url', ...urls }).expect(404);
    expect(db.createBook).not.toHaveBeenCalled();
  });

  it('upload ignores URL fields', async () => {
    const upload = request(app).post('/api/books/upload').field('title', 'T')
      .attach('pdf', Buffer.from('%PDF'), { filename: 'a.pdf', contentType: 'application/pdf' });
    Object.entries(urls).forEach(([key, value]) => upload.field(key, value));
    await upload.expect(201);
    const [, stored] = db.createBook.mock.calls[0];
    expect(stored.pdf_url).toBeUndefined();
    expect(stored.thumbnail_url).toBeUndefined();
    expect(stored.pdf_path).toMatch(/^pdfs\/user-1\//);
  });

  it.each(['patch', 'put'])('%s ignores URL fields', async (method) => {
    db.getBookById.mockResolvedValue({ id: 'book-1', user_id: 'user-1' });
    await request(app)[method]('/api/books/book-1').send({ title: 'T', ...urls }).expect(200);
    expect(db.updateBook).toHaveBeenCalledWith('book-1', { title: 'T' });
  });
});

describe('voice persona writable fields', () => {
  const hostile = { user_id: 'user-2', is_featured: true, is_public: true, is_active: false, total_usage_count: 99, preview_audio_url: 'https://evil/x.wav' };

  it('update writes only what the user edits', async () => {
    await request(app).put('/api/voice-personas/p1').send({ name: 'N', pace: 'slow', ...hostile }).expect(200);
    expect(written).toEqual({ name: 'N', pace: 'slow' });
  });

  it('update drops the stored clip on preview_audio null', async () => {
    await request(app).put('/api/voice-personas/p1').send({ pace: 'fast', preview_audio: null }).expect(200);
    expect(written).toEqual({ pace: 'fast', preview_audio_url: null });
  });

  it('create ignores privileged fields', async () => {
    await request(app).post('/api/voice-personas').send({ name: 'N', ...hostile }).expect(201);
    expect(written).toMatchObject({ user_id: 'user-1', name: 'N', preview_audio_url: null });
    expect(written).not.toHaveProperty('is_public');
    expect(written).not.toHaveProperty('is_featured');
    expect(written).not.toHaveProperty('total_usage_count');
  });
});
