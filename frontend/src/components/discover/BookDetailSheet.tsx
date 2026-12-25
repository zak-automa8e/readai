import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { Flag, Loader2, Plus } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useBooks } from "@/contexts/BooksContext";
import { ListeningApiError } from "@/services/listeningService";
import { discoverService, type PublicBook } from "@/services/discoverService";
import { readPath } from "@/components/reading-room/hooks/useBookFromUrl";
import { RatingLine, StartMode } from "./PublicBookCard";
import { categoryLabel } from "./categoryLabel";
import { num, useT } from "@/i18n";
import { BookReviews } from "./BookReviews";
import { ReportBookDialog } from "./ReportBookDialog";
import { AudioReady } from "./AudioReady";

interface BookDetailSheetProps {
  book: PublicBook | null;
  inLibrary: boolean;
  onClose: () => void;
}

/** One shared book in full, with Add to library, or Open once it is in the reader's library. */
export function BookDetailSheet({ book, inLibrary, onClose }: BookDetailSheetProps) {
  const { books, setCurrentBook, refreshLibrary } = useBooks();
  const { user } = useAuth();
  const { lang, dir, dialogs, discover: t } = useT();
  const navigate = useNavigate();
  const [reporting, setReporting] = useState(false);

  // The owner always has the book in their library; a library entry still loading leaves ownership unknown
  const libraryEntry = book ? books.find((b) => b.id === book.id) : undefined;
  const isReader = libraryEntry?.is_owner === false;
  const canRate = inLibrary && isReader;
  const canReport = Boolean(user) && (inLibrary ? isReader : true);

  const add = useMutation({
    mutationFn: (bookId: string) => discoverService.addToLibrary(bookId),
    onSuccess: () => refreshLibrary(),
    onError: (error) => {
      // 409: it was already there, so refresh the library and show Open
      if (error instanceof ListeningApiError && error.status === 409) {
        void refreshLibrary();
        return;
      }
      toast({ title: t.addFailed, description: t.addFailedBody, variant: "destructive" });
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
      <SheetContent side={dir === "rtl" ? "left" : "right"} className="w-full sm:max-w-md overflow-y-auto">
        {book && (
          <>
            <SheetHeader className="text-start">
              <SheetTitle dir="auto" className="font-serif">{book.title}</SheetTitle>
              <SheetDescription dir={book.author ? "auto" : undefined}>{book.author || t.unknownAuthor}</SheetDescription>
            </SheetHeader>

            <div className="mt-6 space-y-5">
              <div className="aspect-[3/4] max-w-48 bg-muted rounded-sm overflow-hidden">
                {book.thumbnailUrl ? (
                  <img src={book.thumbnailUrl} alt={t.coverOf(book.title)} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-muted-foreground text-sm">{t.noCover}</div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Badge variant="outline">{categoryLabel(book.category, dialogs.share.categories, t.uncategorised)}</Badge>
                <RatingLine book={book} />
                <StartMode mode={book.mode} />
              </div>

              <p dir={book.description ? "auto" : undefined} className="text-sm text-foreground whitespace-pre-line">{book.description || t.noDescription}</p>

              <dl className="text-sm text-muted-foreground space-y-1">
                {book.sharedBy && (
                  <div className="flex gap-2"><dt>{t.sharedBy}</dt><dd className="text-foreground"><bdi>{book.sharedBy}</bdi></dd></div>
                )}
                {book.totalPages !== null && (
                  <div className="flex gap-2"><dt>{t.pages}</dt><dd className="text-foreground"><bdi>{num(book.totalPages, lang)}</bdi></dd></div>
                )}
              </dl>

              <AudioReady book={book} />

              {inLibrary ? (
                <Button className="w-full" onClick={open}>{t.open}</Button>
              ) : (
                <Button className="w-full gap-2" disabled={add.isPending} onClick={() => add.mutate(book.id)}>
                  {add.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
                  {t.addToLibrary}
                </Button>
              )}

              <BookReviews key={book.id} bookId={book.id} canRate={canRate} />

              {canReport && (
                <Button variant="ghost" size="sm" className="gap-2 text-muted-foreground" onClick={() => setReporting(true)}>
                  <Flag className="h-4 w-4" aria-hidden="true" />
                  {t.report}
                </Button>
              )}
            </div>

            {reporting && <ReportBookDialog bookId={book.id} title={book.title} onClose={() => setReporting(false)} />}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
