const supabaseService = require('./supabaseService');

const DAY_MS = 24 * 60 * 60 * 1000;
const STREAK_MIN_SECONDS = 60; // a day counts toward the streak after one minute of reading or listening
const DEFAULT_DAYS = 30;
const MAX_DAYS = 366;

/** The IANA zone if the runtime knows it, else UTC. */
function resolveTimeZone(tz) {
  if (typeof tz !== 'string' || !tz || tz.length > 64) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return 'UTC';
  }
}

/** 1..366 whole days, default 30. */
function resolveDays(value) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n) || n < 1) return DEFAULT_DAYS;
  return Math.min(n, MAX_DAYS);
}

/** Local calendar date (YYYY-MM-DD) of an instant in a zone. */
const localDate = (ms, timeZone) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));

/** The calendar date before a YYYY-MM-DD date (pure date arithmetic, no zone involved). */
const previousDate = (date) => new Date(Date.parse(`${date}T00:00:00Z`) - DAY_MS).toISOString().slice(0, 10);

/**
 * Totals, per-day minutes, per-book time and streaks for one user's sessions.
 * A session's time belongs to the local day it started on (sessions end after a 10-minute gap, so
 * one that crosses midnight is short and rare).
 */
function summarise(sessions, { timeZone, days, nowMs }) {
  const byDay = new Map();
  const byBook = new Map();
  const totals = { seconds: 0, readSeconds: 0, listenSeconds: 0, sessions: 0 };

  for (const s of sessions) {
    const seconds = s.active_seconds || 0;
    if (seconds <= 0) continue; // a session that never got past its first ping holds no time
    const key = s.mode === 'listen' ? 'listenSeconds' : 'readSeconds';
    const date = localDate(Date.parse(s.started_at), timeZone);

    totals.seconds += seconds;
    totals[key] += seconds;
    totals.sessions += 1;

    const day = byDay.get(date) || { date, seconds: 0, readSeconds: 0, listenSeconds: 0 };
    day.seconds += seconds;
    day[key] += seconds;
    byDay.set(date, day);

    const book = byBook.get(s.book_id) || { bookId: s.book_id, seconds: 0, sessions: 0, lastReadAt: null, lastPage: null };
    book.seconds += seconds;
    book.sessions += 1;
    if (!book.lastReadAt || s.last_seen_at > book.lastReadAt) {
      book.lastReadAt = s.last_seen_at;
      book.lastPage = s.last_page;
    }
    byBook.set(s.book_id, book);
  }

  const today = localDate(nowMs, timeZone);
  const window = [];
  for (let d = today, i = 0; i < days; i += 1, d = previousDate(d)) {
    window.unshift(byDay.get(d) || { date: d, seconds: 0, readSeconds: 0, listenSeconds: 0 });
  }
  const sumLast = (n) => window.slice(-n).reduce((acc, d) => acc + d.seconds, 0);

  const counts = (date) => (byDay.get(date)?.seconds || 0) >= STREAK_MIN_SECONDS;
  // Today without reading yet does not break the streak: count from yesterday until the day is over.
  let current = 0;
  for (let d = counts(today) ? today : previousDate(today); counts(d); d = previousDate(d)) current += 1;

  let longest = 0;
  let run = 0;
  let prev = null;
  for (const date of [...byDay.keys()].filter(counts).sort()) {
    run = prev && previousDate(date) === prev ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = date;
  }

  return {
    timeZone,
    today: { date: today, seconds: byDay.get(today)?.seconds || 0 },
    week: { seconds: sumLast(7) },
    totals: { ...totals, averageSessionSeconds: totals.sessions ? Math.round(totals.seconds / totals.sessions) : 0 },
    streak: { current, longest },
    days: window,
    books: [...byBook.values()].sort((a, b) => (a.lastReadAt < b.lastReadAt ? 1 : -1)),
  };
}

/** One CSV cell: quoted when it holds a comma, quote or line break; a leading = + - @ is defused for spreadsheets. */
function cell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Sessions as CSV, newest first, one row per session with time in minutes. */
function toCsv(sessions, titles, timeZone) {
  const header = ['date', 'started_at', 'book', 'mode', 'minutes', 'first_page', 'last_page'];
  const rows = sessions
    .filter((s) => (s.active_seconds || 0) > 0)
    .sort((a, b) => (a.started_at < b.started_at ? 1 : -1))
    .map((s) => [
      localDate(Date.parse(s.started_at), timeZone),
      s.started_at,
      titles.get(s.book_id) || 'Deleted book',
      s.mode,
      (s.active_seconds / 60).toFixed(1),
      s.first_page,
      s.last_page,
    ].map(cell).join(','));
  return `﻿${[header.join(','), ...rows].join('\r\n')}\r\n`; // BOM so Excel opens Arabic titles as UTF-8
}

async function getReadingStats(userId, { tz, days, nowMs = Date.now() } = {}) {
  const sessions = await supabaseService.listUserReadingSessions(userId);
  return summarise(sessions, { timeZone: resolveTimeZone(tz), days: resolveDays(days), nowMs });
}

async function exportReadingCsv(userId, { tz } = {}) {
  const sessions = await supabaseService.listUserReadingSessions(userId);
  const titles = await supabaseService.getBookTitles([...new Set(sessions.map((s) => s.book_id))]);
  return toCsv(sessions, titles, resolveTimeZone(tz));
}

module.exports = { getReadingStats, exportReadingCsv, summarise, toCsv, resolveTimeZone, resolveDays, STREAK_MIN_SECONDS };
