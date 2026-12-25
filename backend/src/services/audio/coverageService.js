const supabaseService = require('../supabaseService');
const extractionService = require('../extraction/extractionService');
const { bookNarratorVoice } = require('./segmentAudioService');
const { isPageSkipped, skipRules } = require('./windowService');

const NONE = { pages: [], ranges: [], seconds: 0 };

/**
 * The pages of one book that are already voiced. Pure.
 * A paragraph belongs to the page it starts on (the player skips it by that page). A page is voiced
 * when every read paragraph starting on it has a clip; a page holding only the tail of an earlier
 * paragraph follows that paragraph. Pages with nothing to voice (skipped, blank) may sit inside a
 * range but never start or end one; a page with no text yet ends it.
 * @param {Object[]} segments rows in seq order (start_page, end_page, text_sha256, status)
 * @param {{textPages: {has: (page: number) => boolean}, isSkipped: (page: number) => boolean, clips: Map<string, number>}} options
 *   clips = seconds of each ready clip in the voice, by text hash
 * @returns {{pages: number[], ranges: number[][], seconds: number}}
 */
function pageCoverage(segments, { textPages, isSkipped, clips }) {
  const starting = new Map();
  const running = new Map();
  let lastPage = 0;
  for (const segment of segments) {
    if (isSkipped(segment.start_page)) continue;
    if (!starting.has(segment.start_page)) starting.set(segment.start_page, []);
    starting.get(segment.start_page).push(segment);
    for (let page = segment.start_page + 1; page <= segment.end_page; page++) running.set(page, segment);
    lastPage = Math.max(lastPage, segment.end_page);
  }
  const ready = (segment) => segment.status === 'final' && clips.has(segment.text_sha256);
  const pages = [];
  const ranges = [];
  let seconds = 0;
  let open = false;
  for (let page = 1; page <= lastPage; page++) {
    const own = starting.get(page);
    const voiced = own || (running.has(page) ? [running.get(page)] : null);
    if (!voiced) {
      if (!textPages.has(page)) open = false;
      continue;
    }
    if (!voiced.every(ready)) {
      open = false;
      continue;
    }
    pages.push(page);
    if (open) ranges[ranges.length - 1][1] = page;
    else ranges.push([page, page]);
    open = true;
    for (const segment of own || []) seconds += clips.get(segment.text_sha256);
  }
  return { pages, ranges, seconds: Math.round(seconds) };
}

const groupBy = (rows, key) => rows.reduce((map, row) => {
  if (!map.has(row[key])) map.set(row[key], []);
  map.get(row[key]).push(row);
  return map;
}, new Map());

/**
 * Coverage in each book's narrator voice, for the books that have any. The number of queries grows
 * with the rows read (pages of 1 000), not with the number of books.
 * @param {Object[]} books rows with id, content_sha256, narrator_voice
 * @param {(book: Object, extractionId: string, textPages: Map<number, string|null>) => Promise<Object>} rulesFor
 * @returns {Promise<Map<string, {pages: number[], ranges: number[][], seconds: number}>>} by book id
 */
async function coverageFor(books, rulesFor) {
  const result = new Map();
  const narrated = books
    .map((book) => ({ book, voice: bookNarratorVoice(book) }))
    .filter(({ book, voice }) => voice && book.content_sha256);
  if (!narrated.length) return result;

  const clipRows = await supabaseService.getReadyClips([...new Set(narrated.map(({ voice }) => voice.hash))]);
  const clipsByVoice = groupBy(clipRows, 'voice_snapshot_sha256');
  const recorded = narrated.filter(({ voice }) => clipsByVoice.has(voice.hash));
  if (!recorded.length) return result;

  const { promptVersion, model } = extractionService.recipe();
  const shas = [...new Set(recorded.map(({ book }) => book.content_sha256))];
  const extractions = await supabaseService.getLiveExtractions(shas, promptVersion, model);
  const extractionBySha = new Map(extractions.map((e) => [e.content_sha256, e.id]));
  const ids = [...extractionBySha.values()];
  if (!ids.length) return result;
  const [segmentRows, pageRows] = await Promise.all([
    supabaseService.getCoverageSegments(ids),
    supabaseService.getCoveragePages(ids),
  ]);
  const segments = groupBy(segmentRows, 'extraction_id');
  const pages = groupBy(pageRows, 'extraction_id');

  for (const { book, voice } of recorded) {
    const extractionId = extractionBySha.get(book.content_sha256);
    if (!segments.has(extractionId)) continue;
    const textPages = new Map((pages.get(extractionId) || []).map((p) => [p.page_number, p.page_type]));
    const rules = await rulesFor(book, extractionId, textPages);
    const clips = new Map(clipsByVoice.get(voice.hash).map((c) => [c.text_sha256, Number(c.duration_seconds) || 0]));
    const coverage = pageCoverage(segments.get(extractionId), { textPages, isSkipped: (page) => isPageSkipped(page, rules), clips });
    if (coverage.pages.length) result.set(book.id, coverage);
  }
  return result;
}

/** Discover: what a new reader would hear (default skip rules). The caller passes public book ids only. */
async function publicCoverage(bookIds) {
  if (!bookIds.length) return new Map();
  const books = await supabaseService.getNarratedBooks(bookIds);
  return coverageFor(books, async (_book, _extractionId, pageTypes) => ({ pageTypes }));
}

/** The reading room: by this reader's own skip rules. The caller has checked they may open the book. */
async function readerCoverage(userId, book) {
  const coverage = await coverageFor([book], (_book, extractionId) => skipRules(userId, book.id, extractionId));
  return coverage.get(book.id) || NONE;
}

module.exports = { pageCoverage, publicCoverage, readerCoverage };
