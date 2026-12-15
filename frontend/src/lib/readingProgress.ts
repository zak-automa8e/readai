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
 * Where the reader is in a book: this browser's saved page first (it is current the moment a page
 * turns), else the server's. A book counts as started once a position was saved past page 1, or ever.
 */
export function bookProgress(book: Book): BookProgress {
  const page = loadPosition(book.id, book.last_read_page).page;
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
