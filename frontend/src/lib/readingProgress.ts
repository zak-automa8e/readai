import type { Book } from "@/contexts/BooksContext";
import { loadPosition } from "@/components/reading-room/readingPosition";
import type { Lang } from "@/contexts/UIContext";
import { COMMON } from "@/i18n/common";

export interface BookProgress {
  page: number;
  pages: number | null;
  /** 0–100, or null when the page count is unknown. */
  percent: number | null;
  started: boolean;
}

/**
 * How far the reader got in a book: the furthest page reached, not where they are now, so going
 * back to re-read or re-listen from an earlier page does not make a finished book look unstarted.
 * This browser's saved position first (it is current the moment a page turns), else the server's.
 */
export function bookProgress(book: Book): BookProgress {
  const position = loadPosition(book.id, book.last_read_page);
  const page = Math.max(position.furthest, book.furthest_page || 0);
  const pages = book.total_pages && book.total_pages > 0 ? book.total_pages : null;
  const percent = pages ? Math.min(100, Math.round((page / pages) * 100)) : null;
  return { page, pages, percent, started: page > 1 || Boolean(book.last_read_at) };
}

/** "0 min", "12 min", "1 h 05 min"; in Arabic, words with the right plural. */
export function formatDuration(seconds: number, lang: Lang = "en") {
  return COMMON[lang].duration(seconds);
}

/** "Today", "Yesterday", "3 days ago", else a short date. */
export function formatAgo(iso: string | undefined, lang: Lang = "en", now = Date.now()) {
  if (!iso) return "";
  const copy = COMMON[lang];
  const then = new Date(iso);
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(new Date(now)) - startOf(then)) / 86_400_000);
  if (days <= 0) return copy.today;
  if (days === 1) return copy.yesterday;
  if (days < 7) return copy.daysAgo(days);
  return then.toLocaleDateString(copy.dateLocale ?? [], { day: "numeric", month: "short", year: then.getFullYear() === new Date(now).getFullYear() ? undefined : "numeric" });
}
