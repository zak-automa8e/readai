const config = require('../config');
const logger = require('../utils/logger');
const supabaseService = require('./supabaseService');
const pdfSource = require('./extraction/pdfSource');
const planService = require('./plans/planService');

/**
 * An owner deleting a book (sharing spec story 3b). With no other reader the book goes completely. Otherwise it
 * becomes a tombstone: the files and extracted content go, the row keeps title, author and cover so the readers
 * who added it keep a greyed card.
 */

const REMOVE_CHUNK = 100;
const LEGACY_PDF_MARKER = '/storage/v1/object/public/readai-media/';

/** Object path of a clip in the audio bucket, from its public URL; null when it was never stored. */
function clipPathOf(row) {
  if (!row.audio_url) return null;
  const marker = `/${config.audio.storageBucket}/`;
  const at = row.audio_url.indexOf(marker);
  return at < 0 ? null : decodeURIComponent(row.audio_url.slice(at + marker.length).split('?')[0]);
}

/** Path of a PDF stored in the old public bucket, from the book's pdf_url; null for any other link. */
function legacyPdfPathOf(pdfUrl) {
  if (!pdfUrl) return null;
  const at = pdfUrl.indexOf(LEGACY_PDF_MARKER);
  if (at < 0) return null;
  const path = decodeURIComponent(pdfUrl.slice(at + LEGACY_PDF_MARKER.length).split('?')[0]);
  return path.startsWith('pdfs/') ? path : null;
}

async function removeFilesIn(bucket, paths) {
  for (let i = 0; i < paths.length; i += REMOVE_CHUNK) {
    await supabaseService.removeFiles(bucket, paths.slice(i, i + REMOVE_CHUNK));
  }
}

/** Hands the content's extractions to another live book with the same PDF; they cascade from their source book row. */
async function handOverExtractions(book) {
  if (!book.content_sha256) return;
  const twinId = await supabaseService.findLiveBookWithContent(book.content_sha256, book.id);
  if (twinId) await supabaseService.repointExtractionSource(book.content_sha256, book.id, twinId);
}

/**
 * Deletes the extraction, its page text and the paragraph clips of a book's PDF content, unless another
 * book that is not deleted has the same content. A clip that another extraction's paragraph also uses stays.
 */
async function removeContent(book) {
  const removed = { extractions: 0, clipRows: 0, clipFiles: 0, contentKept: false };
  if (!book.content_sha256) return removed;
  if (await supabaseService.countLiveBooksWithContent(book.content_sha256, book.id) > 0) {
    await handOverExtractions(book);
    return { ...removed, contentKept: true };
  }

  const extractionIds = await supabaseService.getExtractionIdsByContent(book.content_sha256);
  if (extractionIds.length) {
    const hashes = await supabaseService.getExclusiveSegmentHashes(extractionIds);
    const clips = await supabaseService.getSegmentAudioByTextHashes(hashes);
    const paths = clips.map(clipPathOf).filter(Boolean);
    await removeFilesIn(config.audio.storageBucket, paths);
    await supabaseService.deleteSegmentAudioByTextHashes(hashes);
    await supabaseService.deleteExtractionContent(extractionIds);
    Object.assign(removed, { extractions: extractionIds.length, clipRows: clips.length, clipFiles: paths.length });
  }
  await pdfSource.forgetPdf(book.content_sha256).catch(() => {});
  return removed;
}

/** Removes the book's PDF from storage; returns the path removed (or null: none, or an external link). */
async function removePdf(book) {
  if (book.pdf_path) {
    await removeFilesIn(config.pdfs.bucket, [book.pdf_path]);
    return `${config.pdfs.bucket}/${book.pdf_path}`;
  }
  const legacy = legacyPdfPathOf(book.pdf_url);
  if (legacy) {
    await removeFilesIn(config.audio.storageBucket, [legacy]);
    return `${config.audio.storageBucket}/${legacy}`;
  }
  return null;
}

/**
 * The owner deletes their book. Content and files go first and a failure there leaves the book as it was,
 * so the owner can retry; the flag and the owner's own library row go last.
 * @returns {Promise<{fullyDeleted: boolean, tombstoned: boolean, removed?: Object}>}
 */
async function deleteOwnedBook(book, userId) {
  if (!(await supabaseService.countOtherReaders(book.id, userId))) {
    await handOverExtractions(book);
    await supabaseService.removeUserBook(userId, book.id);
    await supabaseService.deleteBook(book.id);
    // Its queued clip jobs went with it: what they held is free again
    await planService.releaseBookGeneration(book.id);
    return { fullyDeleted: true, tombstoned: false };
  }

  const content = await removeContent(book);
  const pdf = await removePdf(book);
  await supabaseService.updateBook(book.id, {
    deleted_at: new Date().toISOString(),
    visibility: 'private',
    pdf_path: null,
    pdf_url: null,
  });
  await supabaseService.removeUserBook(userId, book.id);
  // The row stays, so its chat outline does not cascade away
  try {
    await supabaseService.deleteBookOutlines(book.id);
  } catch (error) {
    logger.warn('Could not delete the book outline', { bookId: book.id, error: error.message });
  }
  if (content.extractions) await planService.releaseBookGeneration(book.id);

  const removed = { pdf, ...content };
  logger.info('Book deleted, readers keep a greyed card', { bookId: book.id, removed });
  return { fullyDeleted: false, tombstoned: true, removed };
}

module.exports = { deleteOwnedBook };
