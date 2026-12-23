const pageCacheService = require('../services/pageCacheService');
const pdfAccess = require('../services/pdfAccess');
const logger = require('../utils/logger');

const pageController = {
  /**
   * Get or extract page text with caching
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   */
  async getPageText(req, res) {
    try {
      const userId = req.user.id;
      const { bookId, pageNumber, imageData, mimeType, forceRefresh } = req.body;

      if (!bookId || !pageNumber || !imageData) {
        return res.status(400).json({
          error: 'bookId, pageNumber, and imageData are required'
        });
      }

      let processedImageData = imageData;
      let resolvedMimeType = mimeType;

      if (typeof imageData === 'string' && imageData.startsWith('data:')) {
        const matches = imageData.match(/^data:(.+);base64,(.+)$/);

        if (!matches || matches.length !== 3) {
          logger.warn('Invalid image data URI received for page text request', { bookId, pageNumber, userId });
          return res.status(400).json({ error: 'Invalid image data format. Expected base64 data URI.' });
        }

        resolvedMimeType = matches[1];
        processedImageData = matches[2].replace(/\s/g, '');
      }

      if (!resolvedMimeType) {
        resolvedMimeType = 'image/png';
      }

      if (!(await pdfAccess.loadReadableBook(res, userId, bookId))) return undefined;

      logger.info('Processing page text request', { bookId, pageNumber, userId, forceRefresh });

      const result = await pageCacheService.getOrExtractPageText(
        bookId,
        pageNumber,
        processedImageData,
        resolvedMimeType,
        userId,
        forceRefresh === true || forceRefresh === 'true'
      );

      res.json({
        success: true,
        cached: result.cached,
        text: result.text,
        processingTime: result.processingTime
      });

    } catch (error) {
      logger.error('Error in getPageText:', error);
      if (error.name === 'QuotaError') return res.status(error.status).json(error.body);
      res.status(500).json({
        error: 'Failed to process page text',
        details: error.message
      });
    }
  },

  /**
   * Get or generate page audio with caching
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   */
  async getPageAudio(req, res) {
    try {
      const userId = req.user.id;
      const { bookId, pageNumber, text, voicePersona = 'Sadaltager', voicePersonaId, forceRefresh } = req.body;

      if (!bookId || !pageNumber || !text) {
        return res.status(400).json({
          error: 'bookId, pageNumber, and text are required'
        });
      }

      if (!(await pdfAccess.loadReadableBook(res, userId, bookId))) return undefined;

      logger.info('Processing page audio request', { bookId, pageNumber, voicePersona, voicePersonaId, userId, forceRefresh });

      const result = await pageCacheService.getOrGeneratePageAudio(
        bookId,
        pageNumber,
        text,
        voicePersona,
        userId,
        forceRefresh === true || forceRefresh === 'true',
        typeof voicePersonaId === 'string' ? voicePersonaId : null
      );

      res.json({
        success: true,
        cached: result.cached,
        audioUrl: result.audioUrl,
        duration: result.duration,
        processingTime: result.processingTime
      });

    } catch (error) {
      logger.error('Error in getPageAudio:', error);
      if (error.name === 'QuotaError') return res.status(error.status).json(error.body);

      if (error.message && error.message.includes('429')) {
        return res.status(429).json({
          error: 'API rate limit exceeded. Please try again later.',
          details: error.message
        });
      }

      res.status(500).json({
        error: 'Failed to process page audio',
        details: error.message
      });
    }
  }
};

module.exports = pageController;