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
const { summarise, resolveTimeZone, resolveDays } = require('../../src/services/readingStatsService');

const app = express();
app.use(express.json());
app.use('/api/reading', require('../../src/routes/readingRoutes'));

const BOOK = 'b0000000-0000-4000-8000-000000000001';
const OTHER = 'b0000000-0000-4000-8000-000000000002';
const NOW = Date.UTC(2026, 11, 8, 12, 0, 0); // 2026-12-08 12:00 UTC
let seq = 0;

const session = (startedAt, seconds, extra = {}) => ({
  id: `s-${++seq}`,
  user_id: 'reader-1',
  book_id: BOOK,
  mode: 'read',
  started_at: startedAt,
  last_seen_at: new Date(Date.parse(startedAt) + seconds * 1000).toISOString(),
  active_seconds: seconds,
  first_page: 1,
  last_page: 2,
  ...extra,
});
const summary = (rows, opts = {}) => summarise(rows, { timeZone: 'UTC', days: 7, nowMs: NOW, ...opts });

let nowSpy;
beforeEach(() => {
  jest.clearAllMocks();
  db.reset();
  db.state.readingSessions = [];
  seq = 0;
  nowSpy = jest.spyOn(Date, 'now').mockImplementation(() => NOW);
  db.addBook({ id: BOOK, user_id: 'reader-1', title: 'كتاب الداء والدواء' });
  db.addBook({ id: OTHER, user_id: 'reader-1', title: 'Second, "quoted" book' });
});
afterEach(() => nowSpy.mockRestore());

describe('reading stats summary', () => {
  it('is all zeros with no sessions', () => {
    const s = summary([]);
    expect(s.totals).toEqual({ seconds: 0, readSeconds: 0, listenSeconds: 0, sessions: 0, averageSessionSeconds: 0 });
    expect(s.streak).toEqual({ current: 0, longest: 0 });
    expect(s.days).toHaveLength(7);
    expect(s.days[6]).toEqual({ date: '2026-12-08', seconds: 0, readSeconds: 0, listenSeconds: 0 });
    expect(s.days[0].date).toBe('2026-12-02');
    expect(s.books).toEqual([]);
  });

  it('adds up totals by mode, skips empty sessions and averages per session', () => {
    const s = summary([
      session('2026-12-08T09:00:00Z', 600),
      session('2026-12-08T10:00:00Z', 300, { mode: 'listen' }),
      session('2026-12-08T11:00:00Z', 0),
    ]);
    expect(s.totals).toEqual({ seconds: 900, readSeconds: 600, listenSeconds: 300, sessions: 2, averageSessionSeconds: 450 });
    expect(s.today).toEqual({ date: '2026-12-08', seconds: 900 });
  });

  it('puts a session on the local day it started in the viewer time zone', () => {
    // 2026-12-07 20:00 UTC is 2026-12-08 04:00 in Singapore
    const row = session('2026-12-07T20:00:00Z', 120);
    expect(summary([row]).today.seconds).toBe(0);
    expect(summary([row], { timeZone: 'Asia/Singapore' }).today.seconds).toBe(120);
  });

  it('sums the last 7 days for the week and leaves older days out', () => {
    const s = summary([session('2026-12-02T10:00:00Z', 60), session('2026-12-01T10:00:00Z', 600), session('2026-12-08T10:00:00Z', 60)]);
    expect(s.week.seconds).toBe(120);
    expect(s.totals.seconds).toBe(720);
  });

  it('keeps the streak alive through a today with no reading yet, and breaks on a missed day', () => {
    const days = ['2026-12-05', '2026-12-06', '2026-12-07'].map((d) => session(`${d}T10:00:00Z`, 120));
    expect(summary(days).streak).toEqual({ current: 3, longest: 3 });
    expect(summary([...days, session('2026-12-08T10:00:00Z', 120)]).streak.current).toBe(4);
    const gap = [session('2026-12-01T10:00:00Z', 120), session('2026-12-02T10:00:00Z', 120), session('2026-12-06T10:00:00Z', 120)];
    expect(summary(gap).streak).toEqual({ current: 0, longest: 2 });
  });

  it('does not count a day under one minute toward the streak', () => {
    expect(summary([session('2026-12-07T10:00:00Z', 59)]).streak.current).toBe(0);
  });

  it('lists books with their time, newest read first, and the page of the latest session', () => {
    const s = summary([
      session('2026-12-06T10:00:00Z', 100, { book_id: OTHER, last_page: 9 }),
      session('2026-12-07T10:00:00Z', 200, { last_page: 4 }),
      session('2026-12-05T10:00:00Z', 50, { last_page: 2 }),
    ]);
    expect(s.books.map((b) => [b.bookId, b.seconds, b.sessions, b.lastPage])).toEqual([[BOOK, 250, 2, 4], [OTHER, 100, 1, 9]]);
  });

  it('falls back to UTC for an unknown zone and clamps days', () => {
    expect(resolveTimeZone('Not/AZone')).toBe('UTC');
    expect(resolveTimeZone(undefined)).toBe('UTC');
    expect(resolveTimeZone('Asia/Aden')).toBe('Asia/Aden');
    expect(resolveDays('abc')).toBe(30);
    expect(resolveDays('0')).toBe(30);
    expect(resolveDays('9999')).toBe(366);
    expect(resolveDays('14')).toBe(14);
  });
});

describe('GET /api/reading/stats', () => {
  it("returns only the caller's time", async () => {
    db.state.readingSessions.push(session('2026-12-08T10:00:00Z', 300), session('2026-12-08T10:00:00Z', 900, { user_id: 'someone-else' }));
    const res = await request(app).get('/api/reading/stats?tz=UTC&days=7');
    expect(res.status).toBe(200);
    expect(res.body.totals.seconds).toBe(300);
    expect(res.body.days).toHaveLength(7);
    expect(res.body.timeZone).toBe('UTC');
  });

  it('answers 500 with a message when the store fails', async () => {
    db.listUserReadingSessions.mockRejectedValueOnce(new Error('down'));
    const res = await request(app).get('/api/reading/stats');
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('READING_STATS_FAILED');
  });
});

describe('GET /api/reading/export', () => {
  it('downloads a UTF-8 CSV of the caller sessions, newest first, with titles quoted when needed', async () => {
    db.state.readingSessions.push(
      session('2026-12-07T10:00:00Z', 90, { book_id: OTHER, mode: 'listen' }),
      session('2026-12-08T10:00:00Z', 600),
      session('2026-12-08T11:00:00Z', 0),
      session('2026-12-08T10:00:00Z', 60, { user_id: 'someone-else' }),
      session('2026-12-06T10:00:00Z', 60, { book_id: 'b0000000-0000-4000-8000-00000000dead' }),
    );
    const res = await request(app).get('/api/reading/export?tz=UTC');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv; charset=utf-8/);
    expect(res.headers['content-disposition']).toContain('attachment');
    const lines = res.text.replace(/^﻿/, '').trim().split('\r\n');
    expect(lines).toEqual([
      'date,started_at,book,mode,minutes,first_page,last_page',
      '2026-12-08,2026-12-08T10:00:00Z,كتاب الداء والدواء,read,10.0,1,2',
      '2026-12-07,2026-12-07T10:00:00Z,"Second, ""quoted"" book",listen,1.5,1,2',
      '2026-12-06,2026-12-06T10:00:00Z,Deleted book,read,1.0,1,2',
    ]);
  });

  it('defuses a title that a spreadsheet would run as a formula', async () => {
    db.addBook({ id: OTHER, user_id: 'reader-1', title: '=HYPERLINK("x")' });
    db.state.readingSessions.push(session('2026-12-08T10:00:00Z', 60, { book_id: OTHER }));
    const res = await request(app).get('/api/reading/export');
    expect(res.text).toContain(`"'=HYPERLINK(""x"")"`);
  });
});
