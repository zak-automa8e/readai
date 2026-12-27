import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Book } from "@/contexts/BooksContext";
import { bookProgress, formatAgo } from "@/lib/readingProgress";
import { useT } from "@/i18n";
import { BookCover, ProgressLine } from "./LibraryBookItems";

const Eyebrow = ({ children }: { children: React.ReactNode }) => (
  <span className="text-[11.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground rtl:tracking-normal">{children}</span>
);

/**
 * The book you were last in, with the other started books beside it. The Library shows this only
 * while the mini player is closed, so the playing book never appears twice on screen.
 */
export const LibraryContinue = ({ books, onOpen }: { books: Book[]; onOpen: (book: Book) => void }) => {
  const { library: t, lang } = useT();
  const [now, ...others] = books;
  const p = bookProgress(now);
  return (
    <section className="mb-5 flex flex-wrap items-center gap-5 rounded-lg border border-border bg-card p-4 max-md:gap-x-3 max-md:gap-y-4">
      <BookCover book={now} className="w-[84px] shrink-0 max-md:w-16" />
      <div className="min-w-0 flex-1">
        <Eyebrow>{now.mode === "listen" ? t.continueListening : t.continueReading}</Eyebrow>
        <h2 dir="auto" className="mt-1 truncate font-serif text-[22px] font-semibold max-md:line-clamp-2 max-md:whitespace-normal max-md:break-words">{now.title}</h2>
        {now.author && <p dir="auto" className="truncate text-muted-foreground">{now.author}</p>}
        <div className="mt-3 flex items-center gap-3 text-[12.5px] text-muted-foreground max-md:flex-wrap max-md:gap-y-1.5">
          {p.percent !== null && <ProgressLine percent={p.percent} className="max-w-xs flex-1 max-md:basis-full" />}
          <bdi>{t.progress(p.page, p.pages, formatAgo(now.last_read_at, lang))}</bdi>
        </div>
      </div>
      <Button size="lg" className="gap-2 max-md:w-full" onClick={() => onOpen(now)}>
        <Play className="h-4 w-4 fill-current" /> {t.resume}
      </Button>
      {others.length > 0 && (
        <div className="flex w-64 flex-col gap-1 border-s border-border ps-5 max-md:w-full max-md:min-w-0 max-md:border-s-0 max-md:border-t max-md:ps-0 max-md:pt-3">
          <Eyebrow>{t.alsoReading}</Eyebrow>
          {others.map((book) => {
            const q = bookProgress(book);
            return (
              <button key={book.id} className="flex min-w-0 items-center gap-2.5 rounded-md p-1 text-start hover:bg-muted" onClick={() => onOpen(book)}>
                <BookCover book={book} className="w-8 shrink-0" />
                <span className="min-w-0 flex-1">
                  <b dir="auto" className="block truncate text-sm">{book.title}</b>
                  <small className="block truncate text-xs text-muted-foreground">
                    <bdi>{t.progressShort(q.page, q.percent, formatAgo(book.last_read_at, lang))}</bdi>
                  </small>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};
