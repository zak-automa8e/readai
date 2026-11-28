const supabaseService = require('./supabaseService');

const MODES = new Set(['read', 'listen']);

/**
 * Read or Listen per reader (spec O14): the reader's own choice, else the book's mode, which is
 * the owner's choice and every reader's starting point once the book is shared.
 */
const bookModeService = {
  isMode: (value) => MODES.has(value),

  async modeFor(userId, book) {
    const userBook = await supabaseService.getUserBook(userId, book.id);
    return userBook?.mode || book.mode;
  },

  /**
   * While the owner is the only reader, their switch changes the book itself; once anyone else has it
   * (even if it went private again), every switch changes only that reader's own copy. Audio is kept either way.
   */
  async setMode(userId, book, mode) {
    if (book.user_id === userId && await supabaseService.countOtherReaders(book.id, userId) === 0) {
      if (book.mode !== mode) await supabaseService.updateBook(book.id, { mode });
      await supabaseService.setUserBookMode(userId, book.id, null);
    } else {
      await supabaseService.setUserBookMode(userId, book.id, mode);
    }
    return mode;
  },
};

module.exports = bookModeService;
