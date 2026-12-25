// Writes books.total_pages for books that do not have it (Read-mode uploads never got one).
//
// Usage (from backend/, needs poppler's pdfinfo):
//   node scripts/backfill-page-counts.js           dry run: prints the count for each book, writes nothing
//   node scripts/backfill-page-counts.js --apply   writes the counts

const supabaseService = require('../src/services/supabaseService');
const pdfAccess = require('../src/services/pdfAccess');
const { safeDownload } = require('../src/utils/safeFetch');
const pageRenderer = require('../src/services/extraction/pageRenderer');

const apply = process.argv.includes('--apply');

async function main() {
  supabaseService.checkInitialized();
  const db = supabaseService.adminClient;

  const { data: books, error } = await db
    .from('books')
    .select('id, title, pdf_url, pdf_path')
    .is('total_pages', null)
    .is('deleted_at', null);
  if (error) throw error;

  console.log(`${books.length} book(s) without a page count${apply ? '' : ' (dry run)'}`);

  let written = 0;
  for (const book of books) {
    try {
      const link = await pdfAccess.linkFor(book);
      if (!link) {
        console.log(`skip  ${book.id}  no PDF`);
        continue;
      }
      const response = await safeDownload(link.url);
      if (!response.ok) {
        console.log(`skip  ${book.id}  download failed: HTTP ${response.status}`);
        continue;
      }
      const pages = await pageRenderer.pageCountOfBuffer(response.buffer);
      console.log(`${pages} pages  ${book.id}  ${book.title}`);

      if (apply) {
        const { error: updateError } = await db.from('books').update({ total_pages: pages }).eq('id', book.id);
        if (updateError) throw updateError;
        written += 1;
      }
    } catch (err) {
      console.log(`skip  ${book.id}  ${err.message}`);
    }
  }

  if (apply) console.log(`wrote ${written} page count(s)`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
