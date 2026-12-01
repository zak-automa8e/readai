// In-memory stand-in for DiscoverStore: public books with the sharer's name and rating stats.
// state.profiles maps user id to display name; state.ratings holds { book_id, rating } rows.
function createFakeDiscover(state) {
  const matches = (book, search) => !search
    || [book.title, book.author, book.description].some((text) => (text || '').toLowerCase().includes(search.toLowerCase()));

  const decorate = (book) => {
    const ratings = state.ratings.filter((r) => r.book_id === book.id);
    const { user_id: ownerId, ...rest } = book;
    return {
      ...rest,
      shared_by: state.profiles.get(ownerId) || null,
      rating_avg: ratings.length ? ratings.reduce((sum, r) => sum + r.rating, 0) / ratings.length : null,
      rating_count: ratings.length,
    };
  };

  return {
    listPublicBooks: jest.fn(async ({ search, category, sort, page, limit }) => {
      const found = [...state.books.values()]
        .filter((b) => b.visibility === 'public' && !b.deleted_at && (!category || b.category === category) && matches(b, search))
        .sort((a, b) => String(b.shared_at || '').localeCompare(String(a.shared_at || '')))
        .map(decorate);
      if (sort === 'top') found.sort((a, b) => ((b.rating_avg ?? -1) - (a.rating_avg ?? -1)) || (b.rating_count - a.rating_count));
      const offset = (page - 1) * limit;
      return { rows: found.slice(offset, offset + limit), hasMore: found.length > offset + limit };
    }),
    getPublicBook: jest.fn(async (id) => {
      const book = state.books.get(id);
      return book && book.visibility === 'public' && !book.deleted_at ? decorate(book) : null;
    }),
    getLibraryBookIds: jest.fn(async (userId, bookIds) => new Set(state.userBooks
      .filter((u) => u.user_id === userId && bookIds.includes(u.book_id))
      .map((u) => u.book_id))),
  };
}

module.exports = createFakeDiscover;
