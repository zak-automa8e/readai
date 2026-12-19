#!/usr/bin/env node
// Freeze a narrator voice on every public book that has none: the voice with the most ready clips for
// the book, named after the owner's matching persona, else the base voice id.
//   node scripts/backfill-narrators.js           dry run: list what would be frozen
//   node scripts/backfill-narrators.js --apply   write it
// Prints names and counts only, never the persona instructions.
const supabaseService = require('../src/services/supabaseService');
const voicePersonaService = require('../src/services/voicePersonaService');
const { backfillChoice } = require('../src/services/narratorService');

(async () => {
  const apply = process.argv.includes('--apply');
  const { data: books, error } = await supabaseService.adminClient
    .from('books')
    .select('id, title, user_id')
    .eq('visibility', 'public')
    .is('deleted_at', null)
    .is('narrator_voice', null);
  if (error) throw error;

  const personasByOwner = new Map();
  let frozen = 0;
  for (const book of books) {
    const clips = await supabaseService.getBookVoiceClips(book.id);
    if (!personasByOwner.has(book.user_id)) personasByOwner.set(book.user_id, await voicePersonaService.getUserPersonas(book.user_id));
    const choice = backfillChoice(clips, personasByOwner.get(book.user_id));
    if (!choice) {
      console.log(`${book.id}  ${book.title}  no voiced clips, skipped`);
      continue;
    }
    console.log(`${book.id}  ${book.title}  ${choice.snapshot.base_voice} as "${choice.name || '(unnamed)'}"  ${choice.clips} clips${choice.snapshot.instructions ? '  custom style' : ''}`);
    if (apply) {
      await supabaseService.updateBook(book.id, { narrator_voice: choice.snapshot, narrator_name: choice.name });
    }
    frozen += 1;
  }
  console.log(`${books.length} public books without a narrator, ${frozen} ${apply ? 'frozen' : 'would be frozen'}.${apply ? '' : ' Dry run. Add --apply to write.'}`);
})().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
