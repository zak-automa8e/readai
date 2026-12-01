const { loadReadableBook } = require('../services/pdfAccess');
const { recordHeartbeat } = require('../services/readingService');
const logger = require('../utils/logger');

const MODES = new Set(['read', 'listen']);
const MAX_PAGE = 100000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const invalid = (res, message) => res.status(400).json({ error: 'INVALID_HEARTBEAT', message });

const readingController = {
  /**
   * POST /api/reading/heartbeat { bookId, mode, page, sessionId?, resumed? } → { sessionId }
   * Counts the time since the caller's last ping (capped) toward a reading session; see readingService.
   * A sessionId that is not a UUID is treated like an unknown one.
   */
  async heartbeat(req, res) {
    try {
      const { bookId, mode, page, sessionId, resumed } = req.body || {};
      if (typeof bookId !== 'string' || !bookId) return invalid(res, 'bookId is required.');
      if (!MODES.has(mode)) return invalid(res, 'mode must be "read" or "listen".');
      if (!Number.isInteger(page) || page < 1 || page > MAX_PAGE) return invalid(res, 'page must be a positive whole number.');
      if (resumed !== undefined && typeof resumed !== 'boolean') return invalid(res, 'resumed must be true or false.');

      const userId = req.user.id;
      if (!(await loadReadableBook(res, userId, bookId))) return undefined;

      const id = await recordHeartbeat({
        userId,
        bookId,
        mode,
        page,
        sessionId: typeof sessionId === 'string' && UUID.test(sessionId) ? sessionId : null,
        resumed: resumed === true,
      });
      return res.json({ sessionId: id });
    } catch (error) {
      logger.error('Error in heartbeat:', error);
      return res.status(500).json({ error: 'HEARTBEAT_FAILED', message: 'Failed to record reading time.' });
    }
  },
};

module.exports = readingController;
