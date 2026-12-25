import { Headphones, BookOpen, Star } from "lucide-react";
import type { PublicBook } from "@/services/discoverService";
import { decimal, num, useT } from "@/i18n";
import { categoryLabel } from "./categoryLabel";
import { AudioReady } from "./AudioReady";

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

/** One shared book in the Discover grid: the Library tile's cover and type, with the shared facts under it. */
export function PublicBookCard({ book, inLibrary, onOpen }: PublicBookCardProps) {
  const { dialogs, discover: t } = useT();
  return (
    <article
      role="button"
      tabIndex={0}
      aria-label={t.cardLabel(book.title)}
      className="group min-w-0 cursor-pointer"
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
    >
      <span className="block aspect-[3/4] overflow-hidden rounded-[3px] border border-border bg-muted">
        {book.thumbnailUrl ? (
          <img src={book.thumbnailUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-muted-foreground"><BookOpen className="h-5 w-5" /></span>
        )}
      </span>
      <h3 dir="auto" className="mt-2.5 line-clamp-2 text-left font-serif text-[15px] font-semibold leading-snug rtl:text-right">{book.title}</h3>
      <p dir="auto" className="truncate text-left text-[12.5px] text-muted-foreground rtl:text-right">
        {book.author || t.unknownAuthor}
      </p>
      <p className="mt-0.5 flex items-center gap-1.5 truncate text-[12.5px] text-muted-foreground">
        <StartMode mode={book.mode} />
        <span className="truncate">{categoryLabel(book.category, dialogs.share.categories, t.uncategorised)}</span>
      </p>
      <p className="flex items-center gap-1.5 truncate text-[12.5px] text-muted-foreground">
        <RatingLine book={book} />
        {inLibrary && <span className="truncate">{t.inLibrary}</span>}
      </p>
      {book.sharedBy && (
        <p className="truncate text-[12.5px] text-muted-foreground">{t.sharedBy} <bdi>{book.sharedBy}</bdi></p>
      )}
      <AudioReady book={book} maxRanges={2} />
    </article>
  );
}
