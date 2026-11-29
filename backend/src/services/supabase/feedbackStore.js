const logger = require('../../utils/logger');

const RATING_COLUMNS = 'user_id, rating, review, updated_at';

/** Book ratings, reviews and reports. Mixed into SupabaseService (../supabaseService.js); methods run on that instance. */
class FeedbackStore {
  /** Creates or replaces the reader's rating of a book; returns the stored row. */
  async upsertBookRating({ bookId, userId, rating, review }) {
    try {
      const { data, error } = await this.adminClient
        .from('book_ratings')
        .upsert({ book_id: bookId, user_id: userId, rating, review, updated_at: new Date().toISOString() }, { onConflict: 'book_id,user_id' })
        .select(RATING_COLUMNS)
        .single();
      if (error) throw error;
      return data;
    } catch (error) {
      logger.error('Error saving book rating:', error);
      throw error;
    }
  }

  async deleteBookRating(bookId, userId) {
    try {
      const { error } = await this.adminClient.from('book_ratings').delete().eq('book_id', bookId).eq('user_id', userId);
      if (error) throw error;
    } catch (error) {
      logger.error('Error deleting book rating:', error);
      throw error;
    }
  }

  /** The reader's own rating row, or null. */
  async getBookRating(bookId, userId) {
    try {
      const { data, error } = await this.adminClient.from('book_ratings').select(RATING_COLUMNS).eq('book_id', bookId).eq('user_id', userId).maybeSingle();
      if (error) throw error;
      return data || null;
    } catch (error) {
      logger.error('Error reading book rating:', error);
      throw error;
    }
  }

  /** One page of a book's ratings, newest update first, and whether another page follows. */
  async listBookRatings(bookId, { page, limit }) {
    try {
      const offset = (page - 1) * limit;
      const { data, error } = await this.adminClient
        .from('book_ratings')
        .select(RATING_COLUMNS)
        .eq('book_id', bookId)
        .order('updated_at', { ascending: false })
        .range(offset, offset + limit);
      if (error) throw error;
      const rows = data || [];
      return { rows: rows.slice(0, limit), hasMore: rows.length > limit };
    } catch (error) {
      logger.error('Error listing book ratings:', error);
      throw error;
    }
  }

  /** One report per reader per book: a second report replaces the first. */
  async upsertBookReport({ bookId, reporterId, reason, note }) {
    try {
      const { error } = await this.adminClient
        .from('book_reports')
        .upsert({ book_id: bookId, reporter_id: reporterId, reason, note, updated_at: new Date().toISOString() }, { onConflict: 'book_id,reporter_id' });
      if (error) throw error;
    } catch (error) {
      logger.error('Error saving book report:', error);
      throw error;
    }
  }
}

module.exports = FeedbackStore;
