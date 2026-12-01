const express = require('express');
const cors = require('cors');
const imageRoutes = require('./imageRoutes');
const audioRoutes = require('./audioRoutes');
const booksRoutes = require('./booksRoutes');
const authRoutes = require('./authRoutes');
const pageRoutes = require('./pageRoutes');
const chatRoutes = require('./chatRoutes');
const processingRoutes = require('./processingRoutes');
const segmentsRoutes = require('./segmentsRoutes');
const segmentAudioRoutes = require('./segmentAudioRoutes');
const planRoutes = require('./planRoutes');
const readingRoutes = require('./readingRoutes');

const voicePersonaRoutes = require('./voicePersonaRoutes');

const router = express.Router();

// Enable CORS preflight for all routes
router.options('*', cors());

// Health check endpoint
router.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || 'development'
  });
});

// Mount feature routes
router.use('/auth', authRoutes);
router.use('/', imageRoutes);
router.use('/', audioRoutes);
router.use('/books', processingRoutes);
router.use('/books', segmentsRoutes);
router.use('/books', booksRoutes);
router.use('/segments', segmentAudioRoutes);
router.use('/plan', planRoutes);
router.use('/reading', readingRoutes);
router.use('/pages', pageRoutes);
router.use('/chat', chatRoutes);
router.use('/voice-personas', voicePersonaRoutes);

module.exports = router;
