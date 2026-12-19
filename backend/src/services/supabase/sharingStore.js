const logger = require('../../utils/logger');

/** Who else holds a book. Mixed into SupabaseService (../supabaseService.js); methods run on that instance. */
class SharingStore {
  async countOtherReaders(bookId, userId) {
    try {
      const { count, error } = await this.adminClient
        .from('user_books')
        .select('id', { count: 'exact', head: true })
        .eq('book_id', bookId)
        .neq('user_id', userId);
      if (error) throw error;
      return count || 0;
    } catch (error) {
      logger.error('Error counting other readers:', error);
      throw error;
    }
  }

  /** Ready clips per voice for a book: [{ voice_hash, voice_snapshot, clips, seconds }]. */
  async getBookVoiceClips(bookId) {
    const { data, error } = await this.adminClient.rpc('book_voice_clips', { p_book: bookId });
    if (error) throw error;
    return data || [];
  }
}

module.exports = SharingStore;
