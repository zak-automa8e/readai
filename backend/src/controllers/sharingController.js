const supabaseService = require('../services/supabaseService');
const sharingService = require('../services/sharingService');
const narratorService = require('../services/narratorService');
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
      const { visibility, category, rightsConfirmed, narratorPersonaId } = req.body || {};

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

      // The narrator is frozen first, so a refused voice changes nothing
      let narrator = book;
      if (narratorPersonaId) {
        narrator = await narratorService.setNarrator(book, req.user.id, narratorPersonaId);
      } else if (visibility === 'public' && !book.narrator_voice) {
        // The default voice is a convenience: sharing still works if it cannot be worked out
        narrator = await narratorService.setNarrator(book, req.user.id).catch((error) => {
          logger.warn('Default narrator not set', { bookId, error: error.message });
          return book;
        });
      }
      const sharing = await sharingService.setSharing(book, { visibility, category });
      logger.info('Book sharing set', { bookId, userId: req.user.id, visibility });
      return res.json({ success: true, ...sharing, narratorName: narrator.narrator_name ?? null });
    } catch (error) {
      if (error.code === 'INVALID_NARRATOR') return res.status(400).json({ error: 'INVALID_NARRATOR', message: error.message });
      logger.error('Error in setSharing:', error);
      return res.status(500).json({ error: 'SHARING_UPDATE_FAILED', message: 'Failed to update sharing.' });
    }
  },

  /**
   * GET /api/books/:bookId/narrator-options
   * Owner only. { options: [{ value, name, seconds }], selected }: the owner's voices with the seconds
   * already voiced for this book; selected is the book's narrator, else the default.
   */
  async narratorOptions(req, res) {
    try {
      const book = await supabaseService.getBookById(req.params.bookId).catch(() => null);
      if (!book || book.deleted_at) return res.status(404).json({ error: 'NOT_FOUND', message: 'Book not found' });
      if (book.user_id !== req.user.id) {
        return res.status(403).json({ error: 'FORBIDDEN', message: 'Only the owner can choose the book voice' });
      }
      return res.json(await narratorService.narratorOptions(book, req.user.id));
    } catch (error) {
      logger.error('Error in narratorOptions:', error);
      return res.status(500).json({ error: 'NARRATOR_OPTIONS_FAILED', message: 'Failed to load the voices.' });
    }
  },
};

module.exports = sharingController;
