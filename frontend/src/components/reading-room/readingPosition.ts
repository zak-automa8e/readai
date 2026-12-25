/**
 * Where the reader was in a book: the page, and the paragraph being listened to (segment player).
 * Kept in this browser so reopening lands on it at once; the page also goes to the server
 * (user_books.last_read_page), which is the fallback on another device.
 */
export interface ReadingPosition {
  page: number;
  seq: number | null;
  /** The furthest page reached in this browser: progress never goes backwards. */
  furthest: number;
}

const key = (bookId: string) => `readai:position:${bookId}`;

export function loadPosition(bookId: string, serverPage?: number): ReadingPosition {
  const server = serverPage && serverPage > 0 ? serverPage : 0;
  try {
    const stored = JSON.parse(localStorage.getItem(key(bookId)) || "null");
    if (stored && Number.isInteger(stored.page) && stored.page > 0) {
      const furthest = Math.max(Number.isInteger(stored.furthest) ? stored.furthest : 0, stored.page, server);
      return { page: stored.page, seq: Number.isInteger(stored.seq) ? stored.seq : null, furthest };
    }
  } catch {
    // Unreadable: fall back to the server's page
  }
  return { page: server || 1, seq: null, furthest: server };
}

/** No position saved yet, here or on the server (a new library row holds page 1 and no read time). */
export function isFirstOpen(bookId: string, serverPage?: number, serverReadAt?: string) {
  if ((serverPage ?? 0) > 1 || serverReadAt) return false;
  try {
    return localStorage.getItem(key(bookId)) === null;
  } catch {
    return true;
  }
}

export function storePosition(bookId: string, position: { page: number; seq: number | null }) {
  try {
    const furthest = Math.max(loadPosition(bookId).furthest, position.page);
    localStorage.setItem(key(bookId), JSON.stringify({ ...position, furthest }));
  } catch {
    // Storage full or blocked: the server copy of the page still works
  }
}
