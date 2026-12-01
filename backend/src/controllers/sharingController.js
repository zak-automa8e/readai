const supabaseService = require('../services/supabaseService');
const sharingService = require('../services/sharingService');
const logger = require('../utils/logger');

const MESSAGES = {
  CATEGORY_REQUIRED: 'Choose a category before sharing.',
  INVALID_CATEGORY: 'That category is not one of the available ones.',
  RIGHTS_REQUIRED: 'Confirm that you have the right to share this book.',
};

const sharingController = {
  /**
   * PUT /api/books/:bookId/sharing { visibility: 'public'|'private', category?, rightsConfirmed? }
   * Owner only. Going public needs a category and rightsConfirmed === true.
   */
  async setSharing(req, res) {
    try {
      const { bookId } = req.params;
      const { visibility, category, rightsConfirmed } = req.body || {};

      let book;
      try {
        book = await supabaseService.getBookById(bookId);
      } catch (error) {
        if (error.code === 'PGRST116') return res.status(404).json({ error: 'NOT_FOUND', message: 'Book not found' });
        throw error;
      }
      if (book.deleted_at) return res.status(404).json({ error: 'NOT_FOUND', message: 'Book not found' });
      if (book.user_id !== req.user.id) {
        return res.status(403).json({ error: 'FORBIDDEN', message: 'Only the owner can change sharing' });
      }

      if (visibility !== 'public' && visibility !== 'private') {
        return res.status(400).json({ error: 'INVALID_VISIBILITY', message: "visibility must be 'public' or 'private'." });
      }
      if (visibility === 'public') {
        const code = sharingService.publicRequestError({ category, rightsConfirmed });
        if (code) return res.status(400).json({ error: code, message: MESSAGES[code] });
      }

      const sharing = await sharingService.setSharing(book, { visibility, category });
      logger.info('Book sharing set', { bookId, userId: req.user.id, visibility });
      return res.json({ success: true, ...sharing });
    } catch (error) {
      logger.error('Error in setSharing:', error);
      return res.status(500).json({ error: 'SHARING_UPDATE_FAILED', message: 'Failed to update sharing.' });
    }
  },
};

module.exports = sharingController;
