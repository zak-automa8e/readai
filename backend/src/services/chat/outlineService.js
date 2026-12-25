const config = require('../../config');
const logger = require('../../utils/logger');
const supabaseService = require('../supabaseService');
const { call, pdfPart, textPart } = require('./openrouterCall');
const { BOOK_ATTACHED, outlineTask } = require('./prompts');

/** One outline per book content, shared by everyone who reads it. */

const OUTLINE_MAX_TOKENS = 14000;
const MAX_UNCOVERED_SHARE = 0.1;

const inFlight = new Map();
const failedAt = new Map();

/** The model's sections, with any pages it skipped added so that every page can be picked. */
function parseOutline(text, pageCount) {
  const sections = JSON.parse(text).sections
    .map((s) => ({ title: String(s.title || ''), start: Number(s.start), end: Math.min(Number(s.end), pageCount), summary: String(s.summary || '') }))
    .filter((s) => Number.isInteger(s.start) && Number.isInteger(s.end) && s.start >= 1 && s.start <= s.end);
  const covered = new Set();
  sections.forEach((s) => { for (let p = s.start; p <= s.end; p++) covered.add(p); });
  if (pageCount - covered.size > pageCount * MAX_UNCOVERED_SHARE) {
    throw new Error(`Outline covers ${covered.size} of ${pageCount} pages`);
  }
  for (let p = 1; p <= pageCount; p++) {
    if (covered.has(p)) continue;
    let end = p;
    while (end < pageCount && !covered.has(end + 1)) end++;
    sections.push({ title: '', start: p, end, summary: '' });
    p = end;
  }
  return sections.sort((a, b) => a.start - b.start);
}

async function generate({ bookId, sha, buffer, pageCount }) {
  // Another question may have finished it between the first read and now
  if (await supabaseService.getBookOutline(sha)) return;
  const model = config.llm.openrouter.models.chat;
  const { text, usage } = await call('chat outline', {
    model,
    messages: [{
      role: 'user',
      content: [pdfPart(buffer), { ...textPart(BOOK_ATTACHED), cache_control: { type: 'ephemeral' } }, textPart(outlineTask(pageCount))],
    }],
    maxTokens: OUTLINE_MAX_TOKENS,
    json: true,
    sessionId: `book-${sha.slice(0, 16)}`,
    timeoutMs: config.chat.outlineTimeoutMs,
  });
  await supabaseService.saveBookOutline({
    content_sha256: sha, book_id: bookId, page_count: pageCount, sections: parseOutline(text, pageCount), model, cost_usd: usage.costUsd,
  });
}

function startOutline(args) {
  const { sha } = args;
  if (inFlight.has(sha) || Date.now() - (failedAt.get(sha) || -Infinity) < config.chat.outlineRetryMs) return;
  const work = generate(args)
    .catch((error) => {
      failedAt.set(sha, Date.now());
      logger.error('Could not outline a book', { bookId: args.bookId, error: error.message });
    })
    .finally(() => inFlight.delete(sha));
  inFlight.set(sha, work);
}

/**
 * The stored outline, or null when there is none yet. A missing one is generated in the background,
 * so the question that found it missing is not held up for the minutes it takes.
 */
async function getOutline(args) {
  let row;
  try {
    row = await supabaseService.getBookOutline(args.sha);
  } catch (error) {
    // Nowhere to keep an outline, so none is paid for
    logger.error('Could not read book outlines; is migration 20261225_01_book_outlines.sql applied?', { error: error.message });
    return null;
  }
  if (row) return row.sections;
  startOutline(args);
  return null;
}

/** Resolves when no outline is being generated. */
const settled = () => Promise.all(inFlight.values());

module.exports = { getOutline, parseOutline, settled };
