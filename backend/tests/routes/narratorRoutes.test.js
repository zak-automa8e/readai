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
const voicePersonaService = require('../../src/services/voicePersonaService');
const segmentAudio = require('../../src/services/audio/segmentAudioService');
const DiscoverStore = require('../../src/services/supabase/discoverStore');
const { toPublicItem } = require('../../src/services/discoverService');

const app = express();
app.use(express.json());
app.use('/api/books', require('../../src/routes/booksRoutes'));
app.use('/api/books', require('../../src/routes/segmentsRoutes'));

const BOOK = 'b0000000-0000-4000-8000-000000000001';
const SECRET = 'Speak like the sharer\'s private prompt.';
const PERSONA = { id: 'p-calm', user_id: 'owner', name: 'Calm', base_voice_name: 'Zephyr', tone: 'calm' };
const FROZEN = { model: 'test/tts', base_voice: 'Zephyr', instructions: SECRET };
const as = (user) => ({
  get: (url) => request(app).get(url).set('x-test-user', user),
  put: (url, body) => request(app).put(url).set('x-test-user', user).send(body),
  post: (url, body = {}) => request(app).post(url).set('x-test-user', user).send(body),
});
const noLeak = (res) => {
  expect(JSON.stringify(res.body)).not.toMatch(/narrator_voice|Speak like the sharer/);
};

beforeEach(() => {
  jest.clearAllMocks();
  db.reset();
  db.getBookVoiceClips = jest.fn(async () => []);
  jest.spyOn(voicePersonaService, 'getUserPersonas').mockResolvedValue([PERSONA]);
  db.state.profiles.set('owner', 'Owner');
  db.addBook({ id: BOOK, user_id: 'owner', visibility: 'public', category: 'history', narrator_voice: FROZEN, narrator_name: 'Calm', shared_at: '2026-11-01T00:00:00Z' });
  db.state.userBooks.push({ user_id: 'reader', book_id: BOOK, id: 'ub-1' });
  db.state.userBooks.push({ user_id: 'owner', book_id: BOOK, id: 'ub-2' });
});

describe('GET /api/books/:bookId/narrator-options', () => {
  it('answers the owner with options and the selection', async () => {
    const res = await as('owner').get(`/api/books/${BOOK}/narrator-options`);

    expect(res.status).toBe(200);
    // The frozen voice carries a custom prompt no persona produces, so the default applies
    expect(res.body.selected).toBe('base:Sadaltager');
    expect(res.body.options).toContainEqual({ value: 'p-calm', name: 'Calm', seconds: 0 });
    noLeak(res);
  });

  it('is 403 for anyone else and 404 for an unknown book', async () => {
    expect((await as('reader').get(`/api/books/${BOOK}/narrator-options`)).status).toBe(403);
    expect((await as('owner').get('/api/books/b0000000-0000-4000-8000-0000000000ff/narrator-options')).status).toBe(404);
  });
});

describe('PUT /api/books/:bookId/sharing narrator', () => {
  const publish = { visibility: 'public', category: 'history', rightsConfirmed: true };

  it('freezes the chosen persona on the book', async () => {
    db.state.books.get(BOOK).narrator_voice = null;
    const res = await as('owner').put(`/api/books/${BOOK}/sharing`, { ...publish, narratorPersonaId: 'p-calm' });

    expect(res.status).toBe(200);
    expect(db.state.books.get(BOOK).narrator_voice).toMatchObject({ base_voice: 'Zephyr' });
    expect(res.body.narratorName).toBe('Calm');
    noLeak(res);
  });

  it('refuses a persona that is not the owner\'s and changes nothing', async () => {
    const res = await as('owner').put(`/api/books/${BOOK}/sharing`, { ...publish, category: 'science', narratorPersonaId: 'p-stolen' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('INVALID_NARRATOR');
    expect(db.state.books.get(BOOK).category).toBe('history');
  });

  it('keeps an existing narrator when no voice is sent', async () => {
    await as('owner').put(`/api/books/${BOOK}/sharing`, publish);
    expect(db.state.books.get(BOOK).narrator_voice).toEqual(FROZEN);
  });
});

describe('listening in the book voice', () => {
  it('plans the clips in the frozen voice for a reader who does not own it', async () => {
    const voice = await segmentAudio.resolveListenerVoice('reader', { voicePersonaId: 'book-narrator' }, db.state.books.get(BOOK));
    expect(voice.hash).toBe(segmentAudio.snapshotHash(FROZEN));
  });
});

describe('no response carries the frozen voice', () => {
  it('library list', async () => {
    const res = await as('reader').get('/api/books/library');
    expect(res.status).toBe(200);
    expect(res.body.books[0].books.narrator_name).toBe('Calm');
    noLeak(res);
  });

  it('public book detail and Discover list', async () => {
    const detail = await request(app).get(`/api/books/public/${BOOK}`);
    expect(detail.status).toBe(200);
    expect(detail.body.book).toMatchObject({ narrator_name: 'Calm', narratorName: 'Calm' });
    noLeak(detail);

    const list = await request(app).get('/api/books/public');
    expect(list.body.books[0].narrator_name).toBe('Calm');
    noLeak(list);
  });

  it('a Discover item built from a row that carries the frozen voice', () => {
    noLeak({ body: toPublicItem({ id: BOOK, title: 'T', narrator_voice: FROZEN, narrator_name: 'Calm' }, new Set()) });
  });

  it('the book edit response', async () => {
    const res = await as('owner').put(`/api/books/${BOOK}`, { title: 'New title' });
    expect(res.status).toBe(200);
    noLeak(res);
  });

  it('the real stores never select narrator_voice', async () => {
    const selects = [];
    const chain = { select: (columns) => { selects.push(columns); return chain; }, eq: () => chain, is: () => chain, in: () => chain, or: () => chain, order: () => chain, range: () => chain, limit: () => chain, maybeSingle: async () => ({ data: null, error: null }), then: (resolve) => resolve({ data: [], error: null }) };
    const store = Object.assign(new DiscoverStore(), { adminClient: { from: () => chain } });
    await store.listPublicBooks({ page: 1, limit: 5, sort: 'newest' });
    await store.getPublicBook(BOOK);

    expect(selects.length).toBeGreaterThan(0);
    for (const columns of selects) expect(columns).not.toMatch(/narrator_voice|\*/);
    expect(selects[0]).toContain('narrator_name');
  });
});
