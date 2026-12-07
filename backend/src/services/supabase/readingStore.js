const logger = require('../../utils/logger');

const SESSION_COLUMNS = 'id, user_id, book_id, mode, started_at, last_seen_at, active_seconds, first_page, last_page';

/** Reading and listening sessions. Mixed into SupabaseService (../supabaseService.js); methods run on that instance. */
class ReadingStore {
  async getReadingSession(id) {
    try {
      const { data, error } = await this.adminClient.from('reading_time_sessions').select(SESSION_COLUMNS).eq('id', id).maybeSingle();
      if (error) throw error;
      return data || null;
    } catch (error) {
      logger.error('Error reading reading session:', error);
      throw error;
    }
  }

  async insertReadingSession({ userId, bookId, mode, page, now }) {
    try {
      const { data, error } = await this.adminClient
        .from('reading_time_sessions')
        .insert({ user_id: userId, book_id: bookId, mode, started_at: now, last_seen_at: now, active_seconds: 0, first_page: page, last_page: page })
        .select(SESSION_COLUMNS)
        .single();
      if (error) throw error;
      return data;
    } catch (error) {
      logger.error('Error creating reading session:', error);
      throw error;
    }
  }

  /**
   * Adds seconds to a session only if nobody moved it since `session.last_seen_at` was read, so two
   * concurrent pings never count the same stretch twice. Returns the new row, or null when the race was lost.
   */
  async advanceReadingSession(session, { addSeconds, page, now }) {
    try {
      const { data, error } = await this.adminClient
        .from('reading_time_sessions')
        .update({ active_seconds: session.active_seconds + addSeconds, last_seen_at: now, last_page: page })
        .eq('id', session.id)
        .eq('user_id', session.user_id)
        .eq('book_id', session.book_id)
        .eq('mode', session.mode)
        .eq('last_seen_at', session.last_seen_at)
        .select(SESSION_COLUMNS)
        .maybeSingle();
      if (error) throw error;
      return data || null;
    } catch (error) {
      logger.error('Error advancing reading session:', error);
      throw error;
    }
  }
}

module.exports = ReadingStore;
