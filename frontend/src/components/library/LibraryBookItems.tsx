import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Trash2, Pencil, FileText, Share2, Headphones, Download, Globe, BookMinus } from "lucide-react";
import type { Book } from "@/contexts/BooksContext";
import { toast } from "@/hooks/use-toast";
import { listeningService } from "@/services/listeningService";
import { UNAVAILABLE_MESSAGES } from "@/contexts/libraryBook";
import { cn } from "@/lib/utils";

/** Only the owner downloads the PDF (sharing spec S6): a short-lived link that saves the file. */
const DownloadButton = ({ book }: { book: Book }) =>
  book.is_owner && book.has_pdf ? (
    <Button
      variant="ghost"
      size="icon"
      className="h-8 w-8"
      aria-label="Download PDF"
      title="Download PDF"
      onClick={async (e) => {
        e.stopPropagation();
        try {
          const { url } = await listeningService.getPdfLink(book.id, true);
          window.location.assign(url);
        } catch (error) {
          toast({
            title: "Download failed",
            description: error instanceof Error ? error.message : "The PDF could not be downloaded.",
            variant: "destructive",
          });
        }
      }}
    >
      <Download className="h-4 w-4" />
    </Button>
  ) : null;

/** Listen-mode books carry a headphones mark (spec O1). */
const ListenMark = ({ book }: { book: Book }) =>
  book.mode === "listen" ? (
    <Headphones className="h-3.5 w-3.5 shrink-0 text-primary" aria-label="Listen mode" role="img" />
  ) : null;

/** The owner's public book carries a globe mark (spec S1). */
const PublicMark = ({ book }: { book: Book }) =>
  book.is_owner && book.visibility === "public" ? (
    <Globe className="h-3.5 w-3.5 shrink-0 text-primary" aria-label="Shared publicly" role="img" />
  ) : null;

/**
 * A book another reader owns says who shared it (sharing spec story 3); once the uploader made it private
 * or deleted it, the card says that instead (story 3b).
 */
const SharedBy = ({ book }: { book: Book }) =>
  book.is_owner ? null : (
    <p className="text-xs text-muted-foreground mb-1 line-clamp-2">
      {book.unavailable ? UNAVAILABLE_MESSAGES[book.unavailable] : `Shared by ${book.shared_by ?? "another reader"}`}
    </p>
  );

/** Greys a card whose book cannot be opened: faded text and a grayscale cover. */
const dim = (book: Book) => (book.unavailable ? "opacity-60" : "");

interface BookItemProps {
  book: Book;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onShare: () => void;
}

/**
 * The card's actions. The owner shares, downloads, edits and deletes; a reader can only remove the
 * book from their own library (the owner's copy and Discover are untouched).
 */
const BookActions = ({ book, loading, onEdit, onDelete, onShare }: Omit<BookItemProps, "onOpen"> & { loading?: boolean }) => {
  const stop = (action: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    action();
  };
  if (!book.is_owner) {
    return (
      <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Remove from library" title="Remove from library" onClick={stop(onDelete)} disabled={loading}>
        <BookMinus className="h-4 w-4" />
      </Button>
    );
  }
  return (
    <>
      <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Share" title="Share" onClick={stop(onShare)} disabled={loading}>
        <Share2 className="h-4 w-4" />
      </Button>
      <DownloadButton book={book} />
      <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Edit" title="Edit" onClick={stop(onEdit)} disabled={loading}>
        <Pencil className="h-4 w-4" />
      </Button>
      <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Delete" title="Delete" onClick={stop(onDelete)} disabled={loading}>
        <Trash2 className="h-4 w-4" />
      </Button>
    </>
  );
};

/** One book in the library's grid view. */
export const BookGridCard = ({ book, loading, onOpen, onEdit, onDelete, onShare }: BookItemProps & { loading: boolean }) => (
  <Card
    className={cn(
      "shadow-none p-4 flex flex-col relative group",
      book.unavailable ? "cursor-default" : "cursor-pointer transition-colors hover:border-primary/40",
    )}
    onClick={book.unavailable ? undefined : onOpen}
  >
    <div className={cn("aspect-[3/4] bg-muted mb-4 rounded-sm overflow-hidden", book.unavailable && "grayscale opacity-60")}>
      {(() => {
        const coverSrc = book.thumbnail_url || book.coverUrl || book.defaultCover;
        return coverSrc ? (
          <img
            src={coverSrc}
            alt={book.title}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-muted-foreground text-sm">No Cover</div>
        );
      })()}
    </div>

    <div className={cn("flex-1", dim(book))}>
      <h3 className="font-serif font-medium mb-1 line-clamp-2 text-base leading-tight">{book.title}</h3>
      {book.author && (
        <p className="text-xs text-muted-foreground mb-2 line-clamp-1">{book.author}</p>
      )}
      <SharedBy book={book} />
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <ListenMark book={book} />
        <PublicMark book={book} />
        Added {new Date(book.uploadDate).toLocaleDateString()}
      </p>
    </div>

    <div className={cn("absolute bottom-2 end-2 flex gap-1 transition-opacity", !book.unavailable && "opacity-0 group-hover:opacity-100")}>
      <BookActions book={book} loading={loading} onEdit={onEdit} onDelete={onDelete} onShare={onShare} />
    </div>
  </Card>
);

/** One book in the library's list view. */
export const BookListRow = ({ book, onOpen, onEdit, onDelete, onShare }: BookItemProps) => (
  <Card
    className={cn("shadow-none p-4", book.unavailable ? "cursor-default" : "hover:bg-accent/50 transition-colors cursor-pointer")}
    onClick={book.unavailable ? undefined : onOpen}
  >
    <div className="flex items-center gap-4">
      <div className="flex-shrink-0">
        <div className={cn("w-12 h-16 bg-muted rounded-sm flex items-center justify-center", book.unavailable && "grayscale opacity-60")}>
          {(book.coverUrl || book.defaultCover || book.thumbnail_url) ? (
            <img
              src={book.thumbnail_url || book.coverUrl || book.defaultCover}
              alt={book.title}
              className="w-full h-full object-cover rounded-sm"
            />
          ) : (
            <FileText className="w-6 h-6 text-muted-foreground" />
          )}
        </div>
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between">
          <div className={cn("flex-1 min-w-0", dim(book))}>
            <h3 className="font-serif font-medium text-foreground line-clamp-2 text-base leading-tight">
              {book.title}
            </h3>
            {book.author && (
              <p className="text-xs text-muted-foreground line-clamp-1">
                by {book.author}
              </p>
            )}
            <SharedBy book={book} />
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <ListenMark book={book} />
              <PublicMark book={book} />
              Added {new Date(book.uploadDate).toLocaleDateString()}
            </p>
          </div>

          <div className="flex items-center gap-2 ms-4">
            <BookActions book={book} onEdit={onEdit} onDelete={onDelete} onShare={onShare} />
          </div>
        </div>
      </div>
    </div>
  </Card>
);
