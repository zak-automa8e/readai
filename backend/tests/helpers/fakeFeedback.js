// In-memory stand-in for FeedbackStore: ratings and reports, one row per (book, user).
// state.ratings holds { book_id, user_id, rating, review, updated_at }; state.reports holds { book_id, reporter_id, reason, note }.
function createFakeFeedback(state) {
  let tick = 0;
  const now = () => new Date(Date.UTC(2026, 10, 1) + (++tick) * 1000).toISOString();

  const find = (bookId, userId) => state.ratings.find((r) => r.book_id === bookId && r.user_id === userId);

  return {
    upsertBookRating: jest.fn(async ({ bookId, userId, rating, review }) => {
      const existing = find(bookId, userId);
      if (existing) {
        Object.assign(existing, { rating, review, updated_at: now() });
        return { ...existing };
      }
      const row = { book_id: bookId, user_id: userId, rating, review, updated_at: now() };
      state.ratings.push(row);
      return { ...row };
    }),
    deleteBookRating: jest.fn(async (bookId, userId) => {
      state.ratings = state.ratings.filter((r) => !(r.book_id === bookId && r.user_id === userId));
    }),
    getBookRating: jest.fn(async (bookId, userId) => {
      const row = find(bookId, userId);
      return row ? { ...row } : null;
    }),
    listBookRatings: jest.fn(async (bookId, { page, limit }) => {
      const rows = state.ratings
        .filter((r) => r.book_id === bookId)
        .sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')));
      const offset = (page - 1) * limit;
      return { rows: rows.slice(offset, offset + limit).map((r) => ({ ...r })), hasMore: rows.length > offset + limit };
    }),
    upsertBookReport: jest.fn(async ({ bookId, reporterId, reason, note }) => {
      const existing = state.reports.find((r) => r.book_id === bookId && r.reporter_id === reporterId);
      if (existing) Object.assign(existing, { reason, note });
      else state.reports.push({ book_id: bookId, reporter_id: reporterId, reason, note });
    }),
  };
}

module.exports = createFakeFeedback;
