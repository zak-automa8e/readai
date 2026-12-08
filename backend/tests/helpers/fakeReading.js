const crypto = require('crypto');

// In-memory stand-in for ReadingStore. state.readingSessions holds reading_time_sessions rows; the caller resets it.
// advanceReadingSession mirrors the conditional UPDATE: it only writes when last_seen_at is still the value that was read.
function createFakeReading(state) {
  const rows = () => state.readingSessions;

  return {
    getReadingSession: jest.fn(async (id) => {
      const row = rows().find((r) => r.id === id);
      return row ? { ...row } : null;
    }),
    insertReadingSession: jest.fn(async ({ userId, bookId, mode, page, now }) => {
      const row = { id: crypto.randomUUID(), user_id: userId, book_id: bookId, mode, started_at: now, last_seen_at: now, active_seconds: 0, first_page: page, last_page: page };
      rows().push(row);
      return { ...row };
    }),
    advanceReadingSession: jest.fn(async (session, { addSeconds, page, now }) => {
      const row = rows().find((r) => r.id === session.id && r.user_id === session.user_id && r.book_id === session.book_id
        && r.mode === session.mode && r.last_seen_at === session.last_seen_at);
      if (!row) return null;
      Object.assign(row, { active_seconds: session.active_seconds + addSeconds, last_seen_at: now, last_page: page });
      return { ...row };
    }),
    listUserReadingSessions: jest.fn(async (userId) => rows()
      .filter((r) => r.user_id === userId)
      .sort((a, b) => (a.started_at < b.started_at ? -1 : 1))
      .map((r) => ({ ...r }))),
    getBookTitles: jest.fn(async (ids) => new Map(ids.filter((id) => state.books.has(id)).map((id) => [id, state.books.get(id).title]))),
  };
}

module.exports = createFakeReading;
