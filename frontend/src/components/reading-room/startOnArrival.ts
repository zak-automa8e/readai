/**
 * A one-shot hand-off from /welcome: the reader of this book starts playing as soon as it can,
 * once `after` resolves. Nothing else sets it, so every other way into the reader is unchanged.
 */
let pending: { bookId: string; after: Promise<void> } | null = null;

export const startOnArrival = (bookId: string, after: Promise<void> = Promise.resolve()) => {
  pending = { bookId, after };
};

/** Reads the request once: the second call, or another book, gets null. */
export const takeStartOnArrival = (bookId: string) => {
  if (pending?.bookId !== bookId) return null;
  const { after } = pending;
  pending = null;
  return after;
};
