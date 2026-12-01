const supabaseService = require('./supabaseService');

const MAX_REVIEW_LENGTH = 1000;
const MAX_NOTE_LENGTH = 500;
const REVIEW_PAGE_SIZE = 10;
const REPORT_REASONS = new Set(['copyright', 'inappropriate', 'broken', 'other']);

/** The book row, or null when there is no such book (or the id is not a uuid) or the uploader deleted it. */
async function findBook(bookId) {
  try {
    const book = await supabaseService.getBookById(bookId);
    return book.deleted_at ? null : book;
  } catch (error) {
    if (error.code === 'PGRST116' || error.code === '22P02') return null;
    throw error;
  }
}

/** Trimmed text, null when empty; undefined when it is not a string or is longer than max. */
function cleanText(value, max) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  if (text.length > max) return undefined;
  return text || null;
}

/** { rating, review } from a request body, or { error } with the API error code. */
function parseRatingInput(body) {
  const { rating, review } = body || {};
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { error: 'INVALID_RATING', message: 'rating must be a whole number from 1 to 5.' };
  }
  const text = cleanText(review, MAX_REVIEW_LENGTH);
  if (text === undefined) {
    return { error: 'INVALID_REVIEW', message: `review must be text of at most ${MAX_REVIEW_LENGTH} characters.` };
  }
  return { rating, review: text };
}

/** { reason, note } from a request body, or { error } with the API error code. */
function parseReportInput(body) {
  const { reason, note } = body || {};
  if (!REPORT_REASONS.has(reason)) {
    return { error: 'INVALID_REASON', message: 'reason must be copyright, inappropriate, broken or other.' };
  }
  const text = cleanText(note, MAX_NOTE_LENGTH);
  if (text === undefined) {
    return { error: 'INVALID_NOTE', message: `note must be text of at most ${MAX_NOTE_LENGTH} characters.` };
  }
  return { reason, note: text };
}

/** A rating row as the API shape (no user id). */
const toRating = (row) => ({ rating: row.rating, review: row.review || null, updatedAt: row.updated_at });

module.exports = { REVIEW_PAGE_SIZE, findBook, parseRatingInput, parseReportInput, toRating };
