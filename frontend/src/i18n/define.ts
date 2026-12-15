/** Pairs English with Arabic; the Arabic object must have every key (and shape) the English one has. */
export const defineCopy = <T>(en: T) => (ar: T) => ({ en, ar });
