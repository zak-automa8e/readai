const logger = require('../../utils/logger');
const { searchFilter } = require('../../utils/likeFilter');

const BOOK_COLUMNS = 'id, title, author, description, thumbnail_url, total_pages, category, mode, shared_at, user_id, narrator_name';
const ID_CHUNK = 100; // keeps `in (...)` filters inside the URL length limit
const TOP_CANDIDATES = 2000; // "Top rated" ranks at most this many matching books, newest first

const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

// A profile whose display name defaulted to the sign-up email must not publish the address
const publicName = (name) => (name ? String(name).split('@')[0] : null);

/** Public books for Discover. Mixed into SupabaseService (../supabaseService.js); methods run on that instance. */
class DiscoverStore {
  _publicBooksQuery({ search, category }, columns = BOOK_COLUMNS) {
    let query = this.adminClient.from('books').select(columns).eq('visibility', 'public').is('deleted_at', null);
    if (category) query = query.eq('category', category);
    if (search) query = query.or(searchFilter(search));
    return query;
  }

  async _ratingStats(bookIds) {
    const stats = new Map();
    for (const ids of chunks(bookIds, ID_CHUNK)) {
      const { data, error } = await this.adminClient.from('book_rating_stats').select('book_id, rating_avg, rating_count').in('book_id', ids);
      if (error) throw error;
      for (const row of data || []) stats.set(row.book_id, row);
    }
    return stats;
  }

  /** Display names (email-safe) of these users, as a Map from user id; users without a name are left out. */
  async getSharerNames(userIds) {
    const names = new Map();
    for (const ids of chunks([...new Set(userIds)], ID_CHUNK)) {
      const { data, error } = await this.adminClient.from('user_profiles').select('id, display_name').in('id', ids);
      if (error) throw error;
      for (const row of data || []) names.set(row.id, publicName(row.display_name));
    }
    return names;
  }

  /** Adds shared_by (the sharer's display name) and the rating average and count to each row. */
  async _decoratePublicBooks(rows) {
    if (!rows.length) return rows;
    const names = await this.getSharerNames(rows.map((row) => row.user_id));
    const stats = await this._ratingStats(rows.map((row) => row.id));
    return rows.map(({ user_id: ownerId, ...row }) => ({
      ...row,
      shared_by: names.get(ownerId) || null,
      rating_avg: stats.has(row.id) ? Number(stats.get(row.id).rating_avg) : null,
      rating_count: stats.has(row.id) ? stats.get(row.id).rating_count : 0,
    }));
  }

  /** One page of public books and whether another follows. sort: 'newest' (shared_at) or 'top' (rating average, then count). */
  async listPublicBooks({ search, category, sort, page, limit }) {
    try {
      const offset = (page - 1) * limit;
      let rows;
      if (sort === 'top') {
        const { data, error } = await this._publicBooksQuery({ search, category }, 'id')
          .order('shared_at', { ascending: false, nullsFirst: false })
          .limit(TOP_CANDIDATES);
        if (error) throw error;
        const ids = (data || []).map((row) => row.id);
        const stats = await this._ratingStats(ids);
        const rank = (id) => stats.get(id) || { rating_avg: -1, rating_count: 0 };
        // Array.sort is stable, so equal ratings keep the newest-first order
        const ordered = [...ids].sort((a, b) => (Number(rank(b).rating_avg) - Number(rank(a).rating_avg)) || (rank(b).rating_count - rank(a).rating_count));
        const pageIds = ordered.slice(offset, offset + limit + 1);
        if (!pageIds.length) return { rows: [], hasMore: false };
        const { data: books, error: booksError } = await this.adminClient.from('books').select(BOOK_COLUMNS).in('id', pageIds);
        if (booksError) throw booksError;
        const byId = new Map((books || []).map((book) => [book.id, book]));
        rows = pageIds.map((id) => byId.get(id)).filter(Boolean);
      } else {
        const { data, error } = await this._publicBooksQuery({ search, category })
          .order('shared_at', { ascending: false, nullsFirst: false })
          .range(offset, offset + limit);
        if (error) throw error;
        rows = data || [];
      }
      const hasMore = rows.length > limit;
      return { rows: await this._decoratePublicBooks(rows.slice(0, limit)), hasMore };
    } catch (error) {
      logger.error('Error listing public books:', error);
      throw error;
    }
  }

  /** One public book in the same shape, or null when it does not exist or is private. */
  async getPublicBook(bookId) {
    try {
      const { data, error } = await this.adminClient.from('books').select(BOOK_COLUMNS).eq('id', bookId).eq('visibility', 'public').is('deleted_at', null).maybeSingle();
      if (error && error.code !== '22P02') throw error; // 22P02 = not a uuid, so no such book
      if (!data) return null;
      return (await this._decoratePublicBooks([data]))[0];
    } catch (error) {
      logger.error('Error fetching public book:', error);
      throw error;
    }
  }

  /** Which of these books the user has in their library. */
  async getLibraryBookIds(userId, bookIds) {
    try {
      const found = new Set();
      for (const ids of chunks(bookIds, ID_CHUNK)) {
        const { data, error } = await this.adminClient.from('user_books').select('book_id').eq('user_id', userId).in('book_id', ids);
        if (error) throw error;
        for (const row of data || []) found.add(row.book_id);
      }
      return found;
    } catch (error) {
      logger.error('Error reading library membership:', error);
      throw error;
    }
  }
}

module.exports = DiscoverStore;
