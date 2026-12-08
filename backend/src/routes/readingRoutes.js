const express = require('express');
const { authenticateUser } = require('../middleware/authMiddleware');
const { playbackUserLimiter } = require('../middleware/playbackRateLimit');
const readingController = require('../controllers/readingController');

// Mounted at /api/reading
const router = express.Router();

router.post('/heartbeat', authenticateUser, playbackUserLimiter, readingController.heartbeat);
router.get('/stats', authenticateUser, playbackUserLimiter, readingController.stats);
router.get('/export', authenticateUser, playbackUserLimiter, readingController.exportCsv);

module.exports = router;
