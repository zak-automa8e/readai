// In-memory stand-in for TombstoneStore plus the deleted_at filters of the content lookups.
// Uses state.books, userBooks, extractions, segments, segmentAudio and pageTexts.
function createFakeTombstones(state) {
  const live = (book) => !book.deleted_at;

  return {
    removeUserBook: jest.fn(async (userId, bookId) => {
      state.userBooks = state.userBooks.filter((u) => !(u.user_id === userId && u.book_id === bookId));
    }),
    countLiveBooksWithContent: jest.fn(async (sha, exceptBookId) => [...state.books.values()]
      .filter((b) => b.content_sha256 === sha && b.id !== exceptBookId && live(b)).length),
    findLiveBookWithContent: jest.fn(async (sha, exceptBookId) => {
      const twin = [...state.books.values()].find((b) => b.content_sha256 === sha && b.id !== exceptBookId && live(b));
      return twin ? twin.id : null;
    }),
    repointExtractionSource: jest.fn(async (sha, fromBookId, toBookId) => {
      for (const e of state.extractions.values()) {
        if (e.content_sha256 === sha && e.source_book_id === fromBookId) e.source_book_id = toBookId;
      }
    }),
    getExtractionIdsByContent: jest.fn(async (sha) => [...state.extractions.values()].filter((e) => e.content_sha256 === sha).map((e) => e.id)),
    getExclusiveSegmentHashes: jest.fn(async (extractionIds) => {
      const own = new Set(state.segments.filter((s) => extractionIds.includes(s.extraction_id)).map((s) => s.text_sha256));
      const shared = new Set(state.segments.filter((s) => !extractionIds.includes(s.extraction_id)).map((s) => s.text_sha256));
      return [...own].filter((hash) => !shared.has(hash));
    }),
    getSegmentAudioByTextHashes: jest.fn(async (hashes) => state.segmentAudio.filter((r) => hashes.includes(r.text_sha256)).map((r) => ({ ...r }))),
    deleteSegmentAudioByTextHashes: jest.fn(async (hashes) => {
      state.segmentAudio = state.segmentAudio.filter((r) => !hashes.includes(r.text_sha256));
    }),
    // Segments and page text go with their extraction
    deleteExtractionContent: jest.fn(async (extractionIds) => {
      state.segments = state.segments.filter((s) => !extractionIds.includes(s.extraction_id));
      for (const [pageId, text] of state.pageTexts) if (extractionIds.includes(text.extraction_id)) state.pageTexts.delete(pageId);
      for (const id of extractionIds) state.extractions.delete(id);
    }),
    findAccessibleBookByContent: jest.fn(async (userId, sha) => {
      const books = [...state.books.values()].filter((b) => b.content_sha256 === sha && live(b));
      const own = books.find((b) => b.user_id === userId);
      if (own) return { ...own };
      const ref = books.find((b) => state.userBooks.some((u) => u.user_id === userId && u.book_id === b.id));
      return ref ? { ...ref } : null;
    }),
  };
}

module.exports = createFakeTombstones;
