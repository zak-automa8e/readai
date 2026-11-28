import { useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { Loader2, Plus } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { useBooks } from "@/contexts/BooksContext";
import { ListeningApiError } from "@/services/listeningService";
import { discoverService, type PublicBook } from "@/services/discoverService";
import { readPath } from "@/components/reading-room/hooks/useBookFromUrl";
import { RatingLine, StartMode } from "./PublicBookCard";
import { categoryLabel } from "./categoryLabel";

interface BookDetailSheetProps {
  book: PublicBook | null;
  inLibrary: boolean;
  onClose: () => void;
}

/** One shared book in full, with Add to library, or Open once it is in the reader's library. */
export function BookDetailSheet({ book, inLibrary, onClose }: BookDetailSheetProps) {
  const { books, setCurrentBook, refreshLibrary } = useBooks();
  const navigate = useNavigate();

  const add = useMutation({
    mutationFn: (bookId: string) => discoverService.addToLibrary(bookId),
    onSuccess: () => refreshLibrary(),
    onError: (error) => {
      // 409: it was already there, so refresh the library and show Open
      if (error instanceof ListeningApiError && error.status === 409) {
        void refreshLibrary();
        return;
      }
      toast({ title: "Could not add the book", description: "Sign in and try again.", variant: "destructive" });
    },
  });

  const open = () => {
    if (!book) return;
    // Not in the loaded library yet: the reader reopens it from the library once the address names it
    setCurrentBook(books.find((b) => b.id === book.id) ?? null);
    navigate(readPath(book.id));
  };

  return (
    <Sheet open={book !== null} onOpenChange={(next) => !next && onClose()}>
      <SheetContent className="w-full sm:max-w-md overflow-y-auto">
        {book && (
          <>
            <SheetHeader className="text-start">
              <SheetTitle className="font-serif">{book.title}</SheetTitle>
              <SheetDescription>{book.author || "Unknown author"}</SheetDescription>
            </SheetHeader>

            <div className="mt-6 space-y-5">
              <div className="aspect-[3/4] max-w-48 bg-muted rounded-sm overflow-hidden">
                {book.thumbnailUrl ? (
                  <img src={book.thumbnailUrl} alt={`Cover of ${book.title}`} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-muted-foreground text-sm">No Cover</div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Badge variant="outline">{categoryLabel(book.category)}</Badge>
                <RatingLine book={book} />
                <StartMode mode={book.mode} />
              </div>

              <p className="text-sm text-foreground whitespace-pre-line">{book.description || "No description."}</p>

              <dl className="text-sm text-muted-foreground space-y-1">
                {book.sharedBy && (
                  <div className="flex gap-2"><dt>Shared by</dt><dd className="text-foreground">{book.sharedBy}</dd></div>
                )}
                {book.totalPages !== null && (
                  <div className="flex gap-2"><dt>Pages</dt><dd className="text-foreground">{book.totalPages}</dd></div>
                )}
              </dl>

              {inLibrary ? (
                <Button className="w-full" onClick={open}>Open</Button>
              ) : (
                <Button className="w-full gap-2" disabled={add.isPending} onClick={() => add.mutate(book.id)}>
                  {add.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
                  Add to library
                </Button>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
