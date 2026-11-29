const supabaseService = require('../services/supabaseService');
const { REVIEW_PAGE_SIZE, findBook, parseRatingInput, toRating } = require('../services/feedbackService');
const logger = require('../utils/logger');

const notFound = (res) => res.status(404).json({ error: 'NOT_FOUND', message: 'Book not found' });

const positiveInt = (value) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
};

const ratingController = {
  /**
   * PUT /api/books/:bookId/rating { rating, review? }
   * The caller must have the book in their library, must not own it, and the book must still be public.
   */
  async setRating(req, res) {
    try {
      const { bookId } = req.params;
      const userId = req.user.id;

      const book = await findBook(bookId);
      if (!book) return notFound(res);
      if (book.user_id === userId) {
        return res.status(403).json({ error: 'OWNER_CANNOT_RATE', message: 'You cannot rate your own book.' });
      }
      const inLibrary = await supabaseService.getLibraryBookIds(userId, [bookId]);
      if (!inLibrary.has(bookId)) {
        return res.status(403).json({ error: 'NOT_IN_LIBRARY', message: 'Add the book to your library to rate it.' });
      }
      if (book.visibility !== 'public') {
        return res.status(403).json({ error: 'BOOK_PRIVATE', message: 'The owner made this book private.' });
      }

      const input = parseRatingInput(req.body);
      if (input.error) return res.status(400).json({ error: input.error, message: input.message });

      const row = await supabaseService.upsertBookRating({ bookId, userId, rating: input.rating, review: input.review });
      return res.json({ success: true, rating: toRating(row) });
    } catch (error) {
      logger.error('Error in setRating:', error);
      return res.status(500).json({ error: 'RATING_FAILED', message: 'Failed to save the rating.' });
    }
  },

  /** DELETE /api/books/:bookId/rating. Removes the caller's own rating; nothing to remove is not an error. */
  async removeRating(req, res) {
    try {
      const { bookId } = req.params;
      if (!(await findBook(bookId))) return notFound(res);
      await supabaseService.deleteBookRating(bookId, req.user.id);
      return res.json({ success: true });
    } catch (error) {
      logger.error('Error in removeRating:', error);
      return res.status(500).json({ error: 'RATING_FAILED', message: 'Failed to remove the rating.' });
    }
  },

  /** GET /api/books/public/:bookId/reviews?page. Newest first; `mine` is the caller's own rating, or null. */
  async listReviews(req, res) {
    try {
      const { bookId } = req.params;
      if (!(await supabaseService.getPublicBook(bookId))) return notFound(res);

      const page = positiveInt(req.query.page);
      const { rows, hasMore } = await supabaseService.listBookRatings(bookId, { page, limit: REVIEW_PAGE_SIZE });
      const names = await supabaseService.getSharerNames(rows.map((row) => row.user_id));
      const mine = req.user ? await supabaseService.getBookRating(bookId, req.user.id) : null;

      return res.json({
        success: true,
        reviews: rows.map((row) => ({ reviewer: names.get(row.user_id) || null, ...toRating(row) })),
        pagination: { page, limit: REVIEW_PAGE_SIZE, hasMore },
        mine: mine ? toRating(mine) : null,
      });
    } catch (error) {
      logger.error('Error in listReviews:', error);
      return res.status(500).json({ error: 'REVIEWS_FAILED', message: 'Failed to fetch reviews.' });
    }
  },
};

module.exports = ratingController;
