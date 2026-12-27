import { useId } from "react";
import { Headphones, BookOpen, Check, Star } from "lucide-react";
import type { PublicBook } from "@/services/discoverService";
import { decimal, num, useT } from "@/i18n";

/** Average and count, or a plain "No ratings yet". */
export const RatingLine = ({ book }: { book: PublicBook }) => {
  const { lang, discover: t } = useT();
  return book.ratingAvg === null || book.ratingCount === 0 ? (
    <span className="text-xs text-muted-foreground">{t.noRatings}</span>
  ) : (
    <span className="flex items-center gap-1 text-xs text-muted-foreground">
      <Star className="h-3.5 w-3.5 fill-current text-foreground" aria-hidden="true" />
      <span className="text-foreground"><bdi>{decimal(book.ratingAvg, lang)}</bdi></span>
      <span>(<bdi>{num(book.ratingCount, lang)}</bdi>)</span>
    </span>
  );
};

/** The Read or Listen mark a reader starts in. */
export const StartMode = ({ mode }: { mode: PublicBook["mode"] }) => {
  const { discover: t } = useT();
  return mode === "listen" ? (
    <span className="flex items-center gap-1 text-xs text-muted-foreground">
      <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
      {t.listen}
    </span>
  ) : (
    <span className="flex items-center gap-1 text-xs text-muted-foreground">
      <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
      {t.read}
    </span>
  );
};

interface PublicBookCardProps {
  book: PublicBook;
  inLibrary: boolean;
  onOpen: () => void;
}

/** One shared book in the Discover grid: the Library tile's cover and type, with one line of facts under it. */
export function PublicBookCard({ book, inLibrary, onOpen }: PublicBookCardProps) {
  const { common, discover: t } = useT();
  const id = useId();
  const rated = book.ratingAvg !== null && book.ratingCount > 0;
  const minutes = book.audio ? Math.max(1, Math.round(book.audio.seconds / 60)) : 0;
  // Whole hours past the first, so the line fits a narrow card; the details panel has the exact length
  const length = minutes > 0 && common.duration((minutes < 60 ? minutes : Math.round(minutes / 60) * 60) * 60);
  return (
    <article
      role="button"
      tabIndex={0}
      aria-label={t.cardLabel(book.title)}
      aria-describedby={`${id}library ${id}facts`}
      className="group min-w-0 cursor-pointer"
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
    >
      <span className="relative block aspect-[3/4] overflow-hidden rounded-[3px] border border-border bg-muted">
        {book.thumbnailUrl ? (
          <img src={book.thumbnailUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-muted-foreground"><BookOpen className="h-5 w-5" /></span>
        )}
        {inLibrary && (
          <span id={`${id}library`} title={t.inLibrary} className="absolute end-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card text-foreground">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sr-only">{t.inLibrary}</span>
          </span>
        )}
      </span>
      <h3 dir="auto" className="mt-2.5 line-clamp-2 text-left font-serif text-[15px] font-semibold leading-snug rtl:text-right">{book.title}</h3>
      <p dir="auto" className="truncate text-left text-[12.5px] text-muted-foreground rtl:text-right">
        {book.author || t.unknownAuthor}
      </p>
      {(rated || length) && (
        <p id={`${id}facts`} className="mt-0.5 flex items-center gap-3 whitespace-nowrap text-xs text-muted-foreground">
          {rated && <RatingLine book={book} />}
          {length && (
            <span className="flex min-w-0 items-center gap-1" title={length}>
              <Headphones className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="sr-only">{t.audioLength}</span>
              <span className="truncate">{length}</span>
            </span>
          )}
        </p>
      )}
    </article>
  );
}
