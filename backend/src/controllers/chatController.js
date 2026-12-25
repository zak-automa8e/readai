const supabaseService = require('../services/supabaseService');
const bookChatService = require('../services/chat/bookChatService');
const conversationService = require('../services/conversationService');
const pdfAccess = require('../services/pdfAccess');
const planService = require('../services/plans/planService');
const logger = require('../utils/logger');
const config = require('../config');

/**
 * POST /api/chat/upload-book
 * Makes sure the reader may chat about this book and has a conversation for it.
 * The book itself is read when a question is asked.
 */
const uploadBookToGemini = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { bookId, title } = req.body;

    if (!bookId || !title) {
      return res.status(400).json({
        error: 'bookId and title are required'
      });
    }

    logger.info(`Preparing chat - User: ${userId}, Book: ${bookId}`);

    // Verify user has access to this book
    const book = await supabaseService.getBookById(bookId);
    if (!book) {
      return res.status(404).json({
        error: 'Book not found'
      });
    }

    // The PDF goes to a model only for someone who may open it (sharing spec S5)
    const access = await pdfAccess.readAccess(userId, book);
    if (access === 'deleted') return pdfAccess.refuseRead(res, access);
    if (access !== 'ok') {
      return res.status(403).json({
        error: 'Access denied to this book'
      });
    }
    if (!pdfAccess.hasPdf(book)) {
      return res.status(422).json({
        error: 'This book has no PDF'
      });
    }

    // Check if conversation already exists
    let conversation = await supabaseService.getConversationByBookId(userId, bookId);
    
    if (!conversation) {
      // Create new conversation
      conversation = await supabaseService.createConversation({
        userId,
        bookId,
        title: `Chat about "${title}"`,
        conversationType: 'general'
      });
    }

    res.json({
      success: true,
      conversationId: conversation.id,
      expiresAt: null,
      message: 'Book is ready for chat'
    });

  } catch (error) {
    logger.error('Error preparing chat:', error);
    next(error);
  }
};

/**
 * POST /api/chat/message
 * Send a message in an active conversation
 * Stores messages in ai_messages table
 */
const sendMessage = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { conversationId, message } = req.body;

    if (!conversationId || !message) {
      return res.status(400).json({
        error: 'conversationId and message are required'
      });
    }

    if (message.length > 10000) {
      return res.status(400).json({
        error: 'Message too long (max 10000 characters)'
      });
    }

    logger.info(`Sending chat message - User: ${userId}, Conversation: ${conversationId}`);

    // Get conversation with cache info
    const conversation = await supabaseService.getConversationById(conversationId);
    if (!conversation) {
      return res.status(404).json({
        error: 'Conversation not found'
      });
    }

    // Verify user owns this conversation
    if (conversation.user_id !== userId) {
      return res.status(403).json({
        error: 'Access denied to this conversation'
      });
    }

    // Access can be withdrawn after the conversation was started
    const book = await supabaseService.getBookById(conversation.book_id).catch(() => null);
    if (!book) {
      return res.status(404).json({
        error: 'Book not found'
      });
    }
    if (pdfAccess.refuseRead(res, await pdfAccess.readAccess(userId, book))) return;
    if (!pdfAccess.hasPdf(book)) {
      return res.status(422).json({
        error: 'This book has no PDF'
      });
    }

    // Get conversation history
    // An empty stored message is left out, or it would fail validation on every later question
    const history = (await supabaseService.getConversationMessages(conversationId)).filter((m) => m.content);

    // Validate and trim history
    const validation = conversationService.validateHistory(history);
    if (!validation.isValid) {
      return res.status(400).json({
        error: validation.error
      });
    }

    const trimmedHistory = conversationService.trimHistory(history, config.geminiChat?.maxConversationHistory || 10);

    // Count the question first, so parallel requests cannot pass the daily cap
    const questionId = await planService.reserveChatQuestion(userId);

    let response;
    try {
      response = await bookChatService.answer({ book, question: message, history: trimmedHistory });
    } catch (error) {
      await planService.releaseChatQuestion(questionId);
      throw error;
    }

    // Store user message
    await supabaseService.createMessage({
      conversationId,
      role: 'user',
      content: message,
      tokensUsed: response.tokensUsed?.prompt || 0
    });

    // Store assistant response
    const assistantMessage = await supabaseService.createMessage({
      conversationId,
      role: 'assistant',
      content: response.text,
      tokensUsed: response.tokensUsed?.candidates || 0,
      cost: response.costUsd
    });

    logger.info(`Chat message processed successfully - Conversation: ${conversationId}, Tokens: ${response.tokensUsed.total} (${response.tokensUsed.cached} cached)`);

    res.json({
      success: true,
      message: response.text,
      messageId: assistantMessage.id,
      tokensUsed: response.tokensUsed
    });

  } catch (error) {
    logger.error('Error sending chat message:', error);

    if (error instanceof planService.QuotaError) {
      return res.status(error.status).json(error.body);
    }

    if (error instanceof bookChatService.BookTooLargeError) {
      return res.status(413).json({
        error: 'BOOK_TOO_LARGE_FOR_CHAT',
        message: error.message
      });
    }

    next(error);
  }
};

/**
 * DELETE /api/chat/cache/:conversationId
 * Clear the conversation's file fields
 */
const deleteCache = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { conversationId } = req.params;

    logger.info(`Clearing chat file fields - User: ${userId}, Conversation: ${conversationId}`);

    // Get conversation
    const conversation = await supabaseService.getConversationById(conversationId);
    if (!conversation) {
      return res.status(404).json({
        error: 'Conversation not found'
      });
    }

    // Verify user owns this conversation
    if (conversation.user_id !== userId) {
      return res.status(403).json({
        error: 'Access denied to this conversation'
      });
    }

    // Clear file metadata from conversation
    await supabaseService.updateConversation(conversationId, {
      gemini_cache_name: null,
      gemini_file_uri: null,
      cache_expires_at: null
    });

    logger.info(`Chat file deleted successfully - Conversation: ${conversationId}`);

    res.json({
      success: true,
      message: 'File deleted successfully'
    });

  } catch (error) {
    logger.error('Error deleting chat file:', error);
    next(error);
  }
};

/**
 * POST /api/chat/extend-cache
 * Nothing expires: kept so that an already open page gets an answer
 */
const extendCache = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { conversationId } = req.body;

    if (!conversationId) {
      return res.status(400).json({
        error: 'conversationId is required'
      });
    }

    const conversation = await supabaseService.getConversationById(conversationId);
    if (!conversation) {
      return res.status(404).json({
        error: 'Conversation not found'
      });
    }

    if (conversation.user_id !== userId) {
      return res.status(403).json({
        error: 'Access denied to this conversation'
      });
    }

    res.json({
      success: true,
      expiresAt: null,
      isExpired: false,
      message: 'Chat does not expire'
    });

  } catch (error) {
    logger.error('Error checking file expiration:', error);
    next(error);
  }
};

/**
 * GET /api/chat/conversation/:bookId
 * Get or create conversation for a book
 * Returns the existing conversation, or creates a new one
 */
const getOrCreateConversation = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { bookId } = req.params;

    logger.info(`Getting or creating conversation - User: ${userId}, Book: ${bookId}`);

    // Verify user has access to this book
    const book = await supabaseService.getBookById(bookId);
    if (!book) {
      return res.status(404).json({
        error: 'Book not found'
      });
    }

    const hasAccess = await supabaseService.ensureUserHasBookAccess(userId, bookId);
    if (!hasAccess) {
      return res.status(403).json({
        error: 'Access denied to this book'
      });
    }

    // Get existing conversation
    let conversation = await supabaseService.getConversationByBookId(userId, bookId);
    
    if (!conversation) {
      // Create new conversation
      conversation = await supabaseService.createConversation({
        userId,
        bookId,
        title: `Chat about "${book.title}"`,
        conversationType: 'general'
      });
    }

    // Get conversation messages
    const messages = await supabaseService.getConversationMessages(conversation.id);

    // False sends the page to upload-book, which says why this book cannot be chatted about
    const hasActiveCache = pdfAccess.hasPdf(book) && await pdfAccess.readAccess(userId, book) === 'ok';

    logger.info(`Conversation retrieved successfully - ID: ${conversation.id}, Has active cache: ${hasActiveCache}`);

    res.json({
      success: true,
      conversation: {
        id: conversation.id,
        hasActiveCache,
        cacheExpiresAt: null,
        messages: messages || []
      }
    });

  } catch (error) {
    logger.error('Error getting or creating conversation:', error);
    next(error);
  }
};

module.exports = {
  uploadBookToGemini,
  sendMessage,
  deleteCache,
  extendCache,
  getOrCreateConversation
};