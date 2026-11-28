import { Headphones, BookOpen, Star } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { PublicBook } from "@/services/discoverService";
import { categoryLabel } from "./categoryLabel";

/** Average and count, or a plain "No ratings yet". */
export const RatingLine = ({ book }: { book: PublicBook }) =>
  book.ratingAvg === null || book.ratingCount === 0 ? (
    <span className="text-xs text-muted-foreground">No ratings yet</span>
  ) : (
    <span className="flex items-center gap-1 text-xs text-muted-foreground">
      <Star className="h-3.5 w-3.5 fill-current text-foreground" aria-hidden="true" />
      <span className="text-foreground">{book.ratingAvg.toFixed(1)}</span>
      <span>({book.ratingCount})</span>
    </span>
  );

/** The Read or Listen mark a reader starts in. */
export const StartMode = ({ mode }: { mode: PublicBook["mode"] }) =>
  mode === "listen" ? (
    <span className="flex items-center gap-1 text-xs text-muted-foreground">
      <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
      Listen
    </span>
  ) : (
    <span className="flex items-center gap-1 text-xs text-muted-foreground">
      <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
      Read
    </span>
  );

interface PublicBookCardProps {
  book: PublicBook;
  inLibrary: boolean;
  onOpen: () => void;
}

/** One shared book in the Discover grid. */
export function PublicBookCard({ book, inLibrary, onOpen }: PublicBookCardProps) {
  return (
    <Card
      role="button"
      tabIndex={0}
      aria-label={`${book.title}, details`}
      className="shadow-none p-4 flex flex-col cursor-pointer transition-colors hover:border-primary/40"
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
    >
      <div className="aspect-[3/4] bg-muted mb-4 rounded-sm overflow-hidden">
        {book.thumbnailUrl ? (
          <img src={book.thumbnailUrl} alt="" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-muted-foreground text-sm">No Cover</div>
        )}
      </div>
      <h3 className="font-serif font-medium mb-1 line-clamp-2 text-base leading-tight">{book.title}</h3>
      {book.author && <p className="text-xs text-muted-foreground mb-2 line-clamp-1">{book.author}</p>}
      <div className="flex items-center justify-between gap-2 mt-auto pt-2">
        <RatingLine book={book} />
        <StartMode mode={book.mode} />
      </div>
      <div className="flex items-center justify-between gap-2 pt-2 min-h-6">
        <Badge variant="outline" className="text-xs">{categoryLabel(book.category)}</Badge>
        {inLibrary && <span className="text-xs text-muted-foreground">In your library</span>}
      </div>
      {book.sharedBy && <p className="text-xs text-muted-foreground pt-2 line-clamp-1">Shared by {book.sharedBy}</p>}
    </Card>
  );
}
