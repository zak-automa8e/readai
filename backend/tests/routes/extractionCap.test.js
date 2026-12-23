jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
jest.mock('../../src/services/supabaseService', () => require('../helpers/fakeSupabase')());
jest.mock('../../src/middleware/authMiddleware', () => ({
  authenticateUser: (req, res, next) => {
    req.user = { id: 'user-1' };
    next();
  },
}));
jest.mock('../../src/services/llm', () => ({ extractionModel: () => 'test/model', ttsModel: () => 'test/tts' }));
jest.mock('../../src/services/jobs/jobRunner', () => ({ wake: jest.fn() }));

const express = require('express');
const request = require('supertest');
const db = require('../../src/services/supabaseService');
const config = require('../../src/config');
const extraction = require('../../src/services/extraction/extractionService');
const extractPages = require('../../src/services/jobs/handlers/extractPages');

const app = express();
app.use(express.json());
app.use('/api/books', require('../../src/routes/processingRoutes'));
app.use('/api/books', require('../../src/routes/segmentsRoutes'));

const BOOK = 'book-1';
const CAP = 6;
const caps = { ...config.limits.extractionPagesPerDay };
let live;

beforeEach(() => {
  db.reset();
  Object.assign(config.limits.extractionPagesPerDay, caps, { free: CAP });
  db.addBook({ id: BOOK, content_sha256: 'sha-1' });
  db.addPages(BOOK, 40);
  const { promptVersion, model } = extraction.recipe();
  live = { id: 'ext-1', content_sha256: 'sha-1', source_book_id: BOOK, status: 'running', pages_total: 40, pages_done: 0, pages_failed: 0, finalized_through_page: 0, prompt_version: promptVersion, model };
  db.state.extractions.set(live.id, live);
});

const ensure = (page, userId = 'user-1') => extraction.ensureText({ extraction: live, page, ahead: 2, userId });
const counted = () => db.state.extractionUsage.map((u) => u.page_number).sort((a, b) => a - b);
const process = (fromPage) => request(app).post(`/api/books/${BOOK}/process`).send({ fromPage });

it('the default Free cap covers a normal full book', () => {
  expect(caps.free).toBe(300);
});

const getProcessing = () => request(app).get(`/api/books/${BOOK}/processing`);

it('says an extraction stopped by the cap is limited, and continues it once pages are allowed', async () => {
  config.limits.extractionPagesPerDay.free = 4;
  await ensure(1);
  db.state.jobs.forEach((job) => { job.status = 'done'; });

  expect((await getProcessing()).body).toMatchObject({ status: 'running', pagesLimit: { limit: 4 } });

  config.limits.extractionPagesPerDay.free = CAP;
  expect((await getProcessing()).body.pagesLimit).toBeUndefined();
  expect((await ensure(10)).queued).toEqual([9, 10]);
});

it('stops queueing a page that failed twice today', async () => {
  for (let round = 0; round < 2; round++) {
    expect((await ensure(1)).queued).toContain(1);
    db.state.jobs.filter((job) => job.status === 'queued').forEach((job) => { job.status = 'failed'; });
  }

  expect((await ensure(1)).queued).toEqual([]);
  db.state.jobs.forEach((job) => { job.created_at = '2000-01-01T00:00:00Z'; });
  expect((await ensure(1)).queued).toContain(1);
});

it('queues only what the cap leaves, then refuses with 429', async () => {
  expect((await ensure(1)).queued).toEqual([1, 2, 3, 4]);
  expect((await ensure(10)).queued).toEqual([9, 10]);

  const res = await process(20);
  expect(res.status).toBe(429);
  expect(res.body).toMatchObject({ error: 'PAGES_DAILY_LIMIT_REACHED', limit: CAP });
  expect(counted()).toEqual([1, 2, 3, 4, 9, 10]);
});

it('already extracted pages are free and still served at the cap', async () => {
  for (const page of [1, 2, 3, 4]) db.landPage(live, BOOK, page, { blocks: [] });
  config.limits.extractionPagesPerDay.free = 0;

  expect((await process(1)).status).toBe(202);
  expect(counted()).toEqual([]);
});

it('a paying plan has its own cap', async () => {
  db.state.subscriptions.set('user-1', { plan_id: 'basic', status: 'active', ends_at: null });
  await ensure(1);
  await ensure(10);

  expect((await process(20)).status).toBe(202);
});

it('holds the cap for parallel requests', async () => {
  await Promise.all([1, 8, 15, 22, 29].map((page) => ensure(page)));

  expect(counted()).toHaveLength(CAP);
  expect(db.state.jobs.flatMap((j) => j.payload.pages)).toHaveLength(CAP);
});

it('listening at the cap with nothing prepared answers 429', async () => {
  config.limits.extractionPagesPerDay.free = 0;

  const res = await request(app).post(`/api/books/${BOOK}/listen`).send({ fromPage: 1 });

  expect(res.status).toBe(429);
  expect(res.body.error).toBe('PAGES_DAILY_LIMIT_REACHED');
});

it('a failed job gives back the pages it did not extract', async () => {
  await ensure(1);
  db.landPage(live, BOOK, 1, { blocks: [] });

  await extractPages.onFailed(db.state.jobs[0], new Error('model down')).catch(() => {});

  expect(counted()).toEqual([1]);
});

it('queues nothing when the pages cannot be counted', async () => {
  db.reserveExtractionPages.mockRejectedValueOnce(new Error('function does not exist'));

  expect((await process(1)).status).toBe(503);
  expect(db.state.jobs.filter((j) => j.payload.pages)).toHaveLength(0);
});
