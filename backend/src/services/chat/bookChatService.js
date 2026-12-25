const fs = require('fs');
const config = require('../../config');
const logger = require('../../utils/logger');
const pdfSource = require('../extraction/pdfSource');
const pageRenderer = require('../extraction/pageRenderer');
const outlineService = require('./outlineService');
const { call, pdfPart, textPart } = require('./openrouterCall');
const prompts = require('./prompts');

/**
 * Answers a question about a book. A short book is sent whole. A longer one is answered from the pages
 * picked from its outline, and asked again with the whole book when those pages did not hold the answer.
 */

const ANSWER_MAX_TOKENS = 4000;
const PICK_MAX_TOKENS = 2000;

class BookTooLargeError extends Error {
  constructor() {
    super('This book is too large for chat.');
    this.name = 'BookTooLargeError';
  }
}

// An uploaded file never changes, so its cached copy is used; a linked one is fetched each time
async function loadPdf(book) {
  if (book.pdf_path && book.content_sha256) {
    const path = await pdfSource.getPdfFile({ book, contentSha256: book.content_sha256 });
    return { path, sha: book.content_sha256, buffer: await fs.promises.readFile(path) };
  }
  const buffer = await pdfSource.downloadBookPdf(book);
  const sha = pdfSource.sha256(buffer);
  return { path: await pdfSource.rememberPdf(sha, buffer), sha, buffer };
}

async function pickPages({ pageCount, sections, question, history }, usages) {
  const maxPages = config.chat.maxPickedPages;
  const { text } = await call('chat pick', {
    model: config.llm.openrouter.models.chatPick,
    messages: [{ role: 'user', content: [textPart(prompts.pickTask({ pageCount, sections, question, history, maxPages }))] }],
    maxTokens: PICK_MAX_TOKENS,
    json: true,
  }, usages);
  return [...new Set(JSON.parse(text).pages.map(Number))]
    .filter((p) => Number.isInteger(p) && p >= 1 && p <= pageCount)
    .slice(0, maxPages)
    .sort((a, b) => a - b);
}

/** The answer from the picked pages, or null when they could not be chosen or cut out. */
async function answerFromPages({ pdf, pageCount, sections, question, history }, usages) {
  let pages;
  let excerpt;
  try {
    pages = await pickPages({ pageCount, sections, question, history }, usages);
    if (!pages.length) return null;
    excerpt = await pageRenderer.cutPages(pdf.path, pages);
  } catch (error) {
    logger.warn('Could not prepare the pages; sending the whole book', { error: error.message });
    return null;
  }
  const { text } = await call('chat answer from pages', {
    model: config.llm.openrouter.models.chat,
    messages: [...history, { role: 'user', content: [pdfPart(excerpt), textPart(prompts.excerptTask({ pageCount, pages, question }))] }],
    maxTokens: ANSWER_MAX_TOKENS,
  }, usages);
  return text;
}

async function notOnThosePages(question, answer, usages) {
  try {
    const { text } = await call('chat answer check', {
      model: config.llm.openrouter.models.chatPick,
      messages: [{ role: 'user', content: [textPart(prompts.missingTask({ question, answer }))] }],
      maxTokens: PICK_MAX_TOKENS,
      json: true,
    }, usages);
    return JSON.parse(text).missing === true;
  } catch (error) {
    logger.warn('Could not check the answer; keeping it', { error: error.message });
    return false;
  }
}

// The book goes on the first user turn so that later questions share the same cacheable start
async function answerFromBook({ pdf, question, history }, usages) {
  const book = [pdfPart(pdf.buffer), { ...textPart(prompts.BOOK_ATTACHED), cache_control: { type: 'ephemeral' } }];
  const turns = [...history, { role: 'user', content: prompts.rules(question) }];
  const first = turns.findIndex((turn) => turn.role === 'user');
  turns[first] = { role: 'user', content: [...book, textPart(turns[first].content)] };
  const { text } = await call('chat answer from book', {
    model: config.llm.openrouter.models.chat,
    messages: turns,
    maxTokens: ANSWER_MAX_TOKENS,
    sessionId: `book-${pdf.sha.slice(0, 16)}`,
  }, usages);
  return text;
}

function totals(usages) {
  const sum = (key) => usages.reduce((total, usage) => total + (usage[key] || 0), 0);
  const prompt = sum('promptTokens');
  const candidates = sum('completionTokens');
  return {
    tokensUsed: { prompt, candidates, cached: sum('cachedTokens'), total: prompt + candidates },
    costUsd: sum('costUsd'),
  };
}

/**
 * @param {{book: Object, question: string, history: {role: string, content: string}[]}} args
 * @returns {Promise<{text: string, tokensUsed: Object, costUsd: number}>}
 */
async function answer({ book, question, history = [] }) {
  const pdf = await loadPdf(book);
  const pageCount = await pageRenderer.pageCount(pdf.path).catch((error) => {
    logger.warn('Could not count pages; sending the whole book', { error: error.message });
    return null;
  });
  if (pdf.buffer.length > config.chat.maxBytes || pageCount > config.chat.maxPages) throw new BookTooLargeError();

  const turns = history.map(({ role, content }) => ({ role, content }));
  const usages = [];
  if (pageCount > config.chat.wholeBookMaxPages) {
    const sections = await outlineService.getOutline({ bookId: book.id, sha: pdf.sha, buffer: pdf.buffer, pageCount });
    if (sections) {
      const text = await answerFromPages({ pdf, pageCount, sections, question, history: turns }, usages);
      if (text && !(await notOnThosePages(question, text, usages))) return { text, ...totals(usages) };
    }
  }
  const text = await answerFromBook({ pdf, question, history: turns }, usages);
  return { text, ...totals(usages) };
}

module.exports = { answer, BookTooLargeError };
