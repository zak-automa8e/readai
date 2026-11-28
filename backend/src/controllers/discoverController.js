const supabaseService = require('../services/supabaseService');
const { parseListQuery, toPublicItem } = require('../services/discoverService');
const logger = require('../utils/logger');

const libraryIds = (userId, rows) => (userId ? supabaseService.getLibraryBookIds(userId, rows.map((row) => row.id)) : new Set());

const discoverController = {
  /** GET /api/books/public?search&category&sort=newest|top&page&limit. Signed in or not; inLibrary is false when signed out. */
  async listPublicBooks(req, res) {
    try {
      const options = parseListQuery(req.query);
      const { rows, hasMore } = await supabaseService.listPublicBooks(options);
      const inLibrary = await libraryIds(req.user?.id, rows);
      res.json({
        success: true,
        books: rows.map((row) => toPublicItem(row, inLibrary)),
        pagination: { page: options.page, limit: options.limit, hasMore },
      });
    } catch (error) {
      logger.error('Error fetching public books:', error);
      res.status(500).json({ error: 'DISCOVER_FAILED', message: 'Failed to fetch public books.' });
    }
  },

  /** GET /api/books/public/:bookId. 404 when the book does not exist or is private. */
  async getPublicBook(req, res) {
    try {
      const row = await supabaseService.getPublicBook(req.params.bookId);
      if (!row) return res.status(404).json({ error: 'NOT_FOUND', message: 'Book not found' });
      const inLibrary = await libraryIds(req.user?.id, [row]);
      res.json({ success: true, book: toPublicItem(row, inLibrary) });
    } catch (error) {
      logger.error('Error fetching public book:', error);
      res.status(500).json({ error: 'DISCOVER_FAILED', message: 'Failed to fetch the book.' });
    }
  },
};

module.exports = discoverController;
