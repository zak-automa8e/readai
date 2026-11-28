const supabaseService = require('./supabaseService');

const CATEGORIES = new Set(['fiction', 'non_fiction', 'religion', 'history', 'science', 'self_help', 'children', 'education', 'other']);

const fieldsOf = (book) => ({
  visibility: book.visibility || 'private',
  category: book.category || null,
  sharedAt: book.shared_at || null,
  rightsConfirmedAt: book.rights_confirmed_at || null,
});

/** The first rule a public request breaks, as an error code; null when it may go ahead. */
function publicRequestError({ category, rightsConfirmed }) {
  if (category === undefined || category === null || category === '') return 'CATEGORY_REQUIRED';
  if (!CATEGORIES.has(category)) return 'INVALID_CATEGORY';
  if (rightsConfirmed !== true) return 'RIGHTS_REQUIRED';
  return null;
}

/**
 * Going private keeps the category and timestamps, and readers who already added the book keep it (S1).
 * Going public stamps rights_confirmed_at every time and shared_at only the first.
 */
async function setSharing(book, { visibility, category }) {
  if (visibility === 'private') {
    return fieldsOf(await supabaseService.updateBook(book.id, { visibility: 'private' }));
  }
  const now = new Date().toISOString();
  return fieldsOf(await supabaseService.updateBook(book.id, {
    visibility: 'public',
    category,
    rights_confirmed_at: now,
    shared_at: book.shared_at || now,
  }));
}

module.exports = { CATEGORIES, publicRequestError, setSharing };
