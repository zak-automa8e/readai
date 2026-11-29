const supabaseService = require('../services/supabaseService');
const { findBook, parseReportInput } = require('../services/feedbackService');
const logger = require('../utils/logger');

const reportController = {
  /**
   * POST /api/books/:bookId/report { reason, note? }
   * A public book only (404 otherwise); the owner cannot report their own book. One report per reader per book.
   */
  async reportBook(req, res) {
    try {
      const { bookId } = req.params;
      const reporterId = req.user.id;

      const book = await findBook(bookId);
      if (!book || book.visibility !== 'public') {
        return res.status(404).json({ error: 'NOT_FOUND', message: 'Book not found' });
      }
      if (book.user_id === reporterId) {
        return res.status(403).json({ error: 'OWNER_CANNOT_REPORT', message: 'You cannot report your own book.' });
      }

      const input = parseReportInput(req.body);
      if (input.error) return res.status(400).json({ error: input.error, message: input.message });

      await supabaseService.upsertBookReport({ bookId, reporterId, reason: input.reason, note: input.note });
      logger.warn('Book reported', { bookId, reason: input.reason });
      return res.json({ success: true });
    } catch (error) {
      logger.error('Error in reportBook:', error);
      return res.status(500).json({ error: 'REPORT_FAILED', message: 'Failed to send the report.' });
    }
  },
};

module.exports = reportController;
