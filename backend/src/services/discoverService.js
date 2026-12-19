const { CATEGORIES } = require('./sharingService');

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const MAX_SEARCH_LENGTH = 100;

const positiveInt = (value, fallback) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

/** Reads and bounds the Discover query string; an unknown category or sort falls back to "no filter" / newest. */
function parseListQuery(query) {
  const search = typeof query.search === 'string' ? query.search.trim().slice(0, MAX_SEARCH_LENGTH) : '';
  return {
    search,
    category: CATEGORIES.has(query.category) ? query.category : null,
    sort: query.sort === 'top' ? 'top' : 'newest',
    page: positiveInt(query.page, 1),
    limit: Math.min(positiveInt(query.limit, DEFAULT_LIMIT), MAX_LIMIT),
  };
}

/** A store row as the API item (spec story 2). */
const toPublicItem = (row, inLibraryIds) => ({
  id: row.id,
  title: row.title,
  author: row.author || null,
  description: row.description || null,
  thumbnailUrl: row.thumbnail_url || null,
  totalPages: row.total_pages ?? null,
  category: row.category || null,
  mode: row.mode === 'listen' ? 'listen' : 'read',
  sharedBy: row.shared_by || null,
  sharedAt: row.shared_at || null,
  ratingAvg: row.rating_avg ?? null,
  ratingCount: row.rating_count || 0,
  inLibrary: inLibraryIds.has(row.id),
  // Name only: the frozen voice itself holds the persona's prompt and is never selected for Discover
  narrator_name: row.narrator_name ?? null,
  narratorName: row.narrator_name ?? null,
});

module.exports = { parseListQuery, toPublicItem };
