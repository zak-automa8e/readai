const logger = require('../../utils/logger');

const ID_CHUNK = 50; // keeps `in (...)` filters of 64-char hashes inside the URL length limit

const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/** What an owner's delete removes when readers still hold the book. Mixed into SupabaseService (../supabaseService.js); methods run on that instance. */
class TombstoneStore {
  /** Drops one reader's library row; nothing to drop is not an error. */
  async removeUserBook(userId, bookId) {
    const { error } = await this.adminClient.from('user_books').delete().eq('user_id', userId).eq('book_id', bookId);
    if (error) throw error;
  }

  /** How many books other than this one carry the same PDF content and are not deleted. */
  async countLiveBooksWithContent(contentSha256, exceptBookId) {
    try {
      const { count, error } = await this.adminClient
        .from('books')
        .select('id', { count: 'exact', head: true })
        .eq('content_sha256', contentSha256)
        .neq('id', exceptBookId)
        .is('deleted_at', null);
      if (error) throw error;
      return count || 0;
    } catch (error) {
      logger.error('Error counting books with the same content:', error);
      throw error;
    }
  }

  /** Id of another book with the same PDF content that is not deleted; null when there is none. */
  async findLiveBookWithContent(contentSha256, exceptBookId) {
    const { data, error } = await this.adminClient
      .from('books')
      .select('id')
      .eq('content_sha256', contentSha256)
      .neq('id', exceptBookId)
      .is('deleted_at', null)
      .limit(1);
    if (error) throw error;
    return data.length ? data[0].id : null;
  }

  /** Makes another book the source of this content's extractions, so removing the old source row does not cascade them away. */
  async repointExtractionSource(contentSha256, fromBookId, toBookId) {
    const { error } = await this.adminClient
      .from('book_extractions')
      .update({ source_book_id: toBookId })
      .eq('content_sha256', contentSha256)
      .eq('source_book_id', fromBookId);
    if (error) throw error;
  }

  async getExtractionIdsByContent(contentSha256) {
    const { data, error } = await this.adminClient.from('book_extractions').select('id').eq('content_sha256', contentSha256);
    if (error) throw error;
    return data.map((row) => row.id);
  }

  /** Text hashes of these extractions' segments that no segment of any other extraction carries. */
  async getExclusiveSegmentHashes(extractionIds) {
    const own = new Set();
    for (const extractionId of extractionIds) {
      for (const row of await this.getSegmentHashes(extractionId)) own.add(row.text_sha256);
    }
    const shared = new Set();
    for (const hashes of chunks([...own], ID_CHUNK)) {
      const rows = await this.selectAll(() => this.adminClient
        .from('segments')
        .select('id, text_sha256')
        .in('text_sha256', hashes)
        .not('extraction_id', 'in', `(${extractionIds.join(',')})`)
        .order('id', { ascending: true }));
      for (const row of rows) shared.add(row.text_sha256);
    }
    return [...own].filter((hash) => !shared.has(hash));
  }

  /** Every stored clip (any voice) of these paragraph texts. */
  async getSegmentAudioByTextHashes(textHashes) {
    const rows = [];
    for (const hashes of chunks(textHashes, ID_CHUNK)) {
      rows.push(...await this.selectAll(() => this.adminClient
        .from('segment_audio')
        .select('id, text_sha256, voice_snapshot_sha256, audio_url')
        .in('text_sha256', hashes)
        .order('id', { ascending: true })));
    }
    return rows;
  }

  async deleteSegmentAudioByTextHashes(textHashes) {
    for (const hashes of chunks(textHashes, ID_CHUNK)) {
      const { error } = await this.adminClient.from('segment_audio').delete().in('text_sha256', hashes);
      if (error) throw error;
    }
  }

  /** Deletes the extractions with their page text; segments and jobs go with them by cascade. */
  async deleteExtractionContent(extractionIds) {
    const { error: textError } = await this.adminClient.from('page_text').delete().in('extraction_id', extractionIds);
    if (textError) throw textError;
    const { error } = await this.adminClient.from('book_extractions').delete().in('id', extractionIds);
    if (error) throw error;
  }
}

module.exports = TombstoneStore;
