import { Trash2, Pencil, BookOpen, Share2, Headphones, Download, Globe, BookMinus, Play } from "lucide-react";
import type { Book } from "@/contexts/BooksContext";
import { toast } from "@/hooks/use-toast";
import { listeningService } from "@/services/listeningService";
import { currentCopy, useT } from "@/i18n";
import { bookProgress } from "@/lib/readingProgress";
import { cn } from "@/lib/utils";

export interface BookItemProps {
  book: Book;
  loading?: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onShare: () => void;
}

const coverOf = (book: Book) => book.thumbnail_url || book.coverUrl || book.defaultCover;

/** A book cover at a fixed 3:4, or a blank with a book mark; greyed when the book cannot be opened. */
export const BookCover = ({ book, className }: { book: Book; className?: string }) => {
  const src = coverOf(book);
  return (
    <span className={cn("block aspect-[3/4] overflow-hidden rounded-[3px] border border-border bg-muted", book.unavailable && "opacity-55 grayscale", className)}>
      {src ? (
        <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-muted-foreground"><BookOpen className="h-5 w-5" /></span>
      )}
    </span>
  );
};

export const ProgressLine = ({ percent, className }: { percent: number; className?: string }) => (
  <span className={cn("block h-1 overflow-hidden rounded-sm bg-border", className)}>
    <span className="block h-full bg-primary" style={{ width: `${percent}%` }} />
  </span>
);

/** The line under a title: where you are, or how long the book is, or why it is greyed. */
export const useBookWhere = () => {
  const { library: t, common } = useT();
  return (book: Book) => {
    if (book.unavailable) return t[book.unavailable];
    const p = bookProgress(book);
    if (p.started) return t.where(p.page, p.pages, p.percent);
    return t.unstarted(p.pages, p.pages ? common.pages(p.pages) : "");
  };
};

/** Listen mode, public, or who shared it: small marks before the meta line. */
const Marks = ({ book }: { book: Book }) => {
  const { library: t } = useT();
  return (
    <>
      {book.mode === "listen" && <Headphones className="h-3 w-3 shrink-0" aria-label={t.listenMode} role="img" />}
      {book.is_owner && book.visibility === "public" && <Globe className="h-3 w-3 shrink-0" aria-label={t.sharedPublicly} role="img" />}
    </>
  );
};

const iconBtn = "inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50";

async function downloadPdf(book: Book) {
  const t = currentCopy().library;
  try {
    const { url } = await listeningService.getPdfLink(book.id, true);
    window.location.assign(url);
  } catch (error) {
    toast({ title: t.downloadFailed, description: error instanceof Error ? error.message : t.downloadFailedBody, variant: "destructive" });
  }
}

/**
 * The owner shares, downloads (sharing spec S6), edits and deletes; a reader can only remove the
 * book from their own library (the owner's copy and Discover are untouched).
 */
export const BookActions = ({ book, loading, onEdit, onDelete, onShare }: Omit<BookItemProps, "onOpen">) => {
  const { library: t, common } = useT();
  const stop = (action: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    action();
  };
  if (!book.is_owner) {
    return (
      <button className={iconBtn} aria-label={t.removeAction} title={t.removeAction} onClick={stop(onDelete)} disabled={loading}>
        <BookMinus className="h-4 w-4" />
      </button>
    );
  }
  return (
    <>
      <button className={iconBtn} aria-label={t.share} title={t.share} onClick={stop(onShare)} disabled={loading}><Share2 className="h-4 w-4" /></button>
      {book.has_pdf && (
        <button className={iconBtn} aria-label={t.download} title={t.download} onClick={stop(() => downloadPdf(book))}><Download className="h-4 w-4" /></button>
      )}
      <button className={iconBtn} aria-label={t.edit} title={t.edit} onClick={stop(onEdit)} disabled={loading}><Pencil className="h-4 w-4" /></button>
      <button className={iconBtn} aria-label={common.delete} title={common.delete} onClick={stop(onDelete)} disabled={loading}><Trash2 className="h-4 w-4" /></button>
    </>
  );
};

/** Grid tile: the cover carries progress; hovering it offers Open and the book's actions. */
export const BookTile = ({ book, loading, onOpen, onEdit, onDelete, onShare }: Omit<BookItemProps, "onEdit" | "onDelete" | "onShare"> & Partial<Pick<BookItemProps, "onEdit" | "onDelete" | "onShare">>) => {
  const { library: t } = useT();
  const where = useBookWhere();
  const hasActions = Boolean(onEdit && onDelete && onShare);
  const p = bookProgress(book);
  return (
    <article className={cn("group min-w-0", !book.unavailable && "cursor-pointer")} onClick={book.unavailable ? undefined : onOpen}>
      <div className="relative">
        <BookCover book={book} />
        {!book.unavailable && p.started && p.percent !== null && (
          <ProgressLine percent={p.percent} className="absolute inset-x-1.5 bottom-1.5 bg-black/40" />
        )}
        <div className={cn(
          "absolute inset-0 flex flex-col items-center justify-center gap-2.5 rounded-[3px] bg-black/45 transition-opacity",
          book.unavailable ? "opacity-100" : "opacity-0 focus-within:opacity-100 group-hover:opacity-100",
        )}>
          {!book.unavailable && (
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-primary-foreground" aria-hidden="true">
              <Play className="h-[18px] w-[18px] fill-current" />
            </span>
          )}
          {hasActions && (
            <span className="flex gap-0.5 rounded-md bg-card">
              <BookActions book={book} loading={loading} onEdit={onEdit!} onDelete={onDelete!} onShare={onShare!} />
            </span>
          )}
        </div>
      </div>
      <div className={cn(book.unavailable && "opacity-60")}>
        <h3 dir="auto" className="mt-2.5 line-clamp-2 text-left font-serif text-[15px] font-semibold leading-snug rtl:text-right">{book.title}</h3>
        <p dir="auto" className="truncate text-left text-[12.5px] rtl:text-right text-muted-foreground">
          {book.author || (!book.is_owner && t.sharedBy(book.shared_by)) || " "}
        </p>
        <p className="flex items-center gap-1.5 truncate text-[12.5px] text-muted-foreground"><Marks book={book} /><bdi>{where(book)}</bdi></p>
      </div>
    </article>
  );
};

/** List row: the same facts in one line, for scanning many books. */
export const BookListRow = ({ book, loading, onOpen, onEdit, onDelete, onShare }: BookItemProps) => {
  const { library: t } = useT();
  const where = useBookWhere();
  const p = bookProgress(book);
  return (
    <div
      className={cn("group flex items-center gap-4 border-b border-border px-2 py-2.5", !book.unavailable && "cursor-pointer hover:bg-muted")}
      onClick={book.unavailable ? undefined : onOpen}
    >
      <BookCover book={book} className="w-9 shrink-0" />
      <div className={cn("min-w-0 flex-1", book.unavailable && "opacity-60")}>
        <h3 dir="auto" className="truncate text-left font-serif text-[15px] font-semibold rtl:text-right">{book.title}</h3>
        <p dir="auto" className="truncate text-left text-xs text-muted-foreground rtl:text-right">
          {book.author || (!book.is_owner ? t.sharedBy(book.shared_by) : "")}
        </p>
      </div>
      <div className="hidden w-56 items-center gap-2 text-xs text-muted-foreground md:flex">
        {!book.unavailable && p.started && p.percent !== null && <ProgressLine percent={p.percent} className="flex-1" />}
        <span className="flex items-center gap-1.5 whitespace-nowrap"><Marks book={book} /><bdi>{where(book)}</bdi></span>
      </div>
      <div className="flex gap-0.5"><BookActions book={book} loading={loading} onEdit={onEdit} onDelete={onDelete} onShare={onShare} /></div>
    </div>
  );
};
