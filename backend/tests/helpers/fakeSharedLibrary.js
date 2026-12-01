// In-memory stand-in for the library reads and the remove/delete writes of SupabaseService.
// Uses state.books, state.userBooks and state.profiles (user id to display name).
function createFakeSharedLibrary(state) {
  const publicName = (name) => (name ? String(name).split('@')[0] : null);

  // Just enough of adminClient for `.from('user_books').delete().eq(...).eq(...)`
  const adminClient = {
    from(table) {
      return {
        delete() {
          const filters = {};
          const chain = {
            eq(column, value) {
              filters[column] = value;
              return chain;
            },
            then(resolve) {
              if (table === 'user_books') {
                state.userBooks = state.userBooks.filter((row) => !Object.entries(filters).every(([k, v]) => row[k] === v));
              }
              resolve({ data: null, error: null });
            },
          };
          return chain;
        },
      };
    },
  };

  return {
    adminClient,
    getUserBooks: jest.fn(async (userId) => state.userBooks
      .filter((row) => row.user_id === userId)
      .map((row) => ({ ...row, books: { ...state.books.get(row.book_id) } }))),
    getSharerNames: jest.fn(async (userIds) => new Map(userIds
      .filter((id) => state.profiles.has(id))
      .map((id) => [id, publicName(state.profiles.get(id))]))),
    // Deleting a book cascades to every reader's library row and to the extractions it is the source of
    deleteBook: jest.fn(async (bookId) => {
      state.books.delete(bookId);
      state.userBooks = state.userBooks.filter((row) => row.book_id !== bookId);
      for (const [id, e] of state.extractions) {
        if (e.source_book_id !== bookId) continue;
        state.extractions.delete(id);
        state.segments = state.segments.filter((s) => s.extraction_id !== id);
      }
    }),
  };
}

module.exports = createFakeSharedLibrary;
