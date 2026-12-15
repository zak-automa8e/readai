import { BookTile } from "@/components/library/LibraryBookItems";
import type { Book } from "@/contexts/BooksContext";
import { bookProgress } from "@/lib/readingProgress";
import { useT } from "@/i18n";

const UP_NEXT_MAX = 5;

const Shelf = ({ title, books, onOpen }: { title: string; books: Book[]; onOpen: (book: Book) => void }) => (
  <section className="space-y-3">
    <h2 className="font-serif text-xl font-semibold">{title}</h2>
    <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-[18px] gap-y-[22px]">
      {books.map((book) => <BookTile key={book.id} book={book} onOpen={() => onOpen(book)} />)}
    </div>
  </section>
);

/** Continue (started books, most recently read first) and Up next (up to five unstarted). */
export const HomeShelves = ({ books, onOpen }: { books: Book[]; onOpen: (book: Book) => void }) => {
  const { home: t } = useT();
  const available = books.filter((b) => !b.unavailable);
  const reading = available.filter((b) => bookProgress(b).started);
  const upNext = available.filter((b) => !bookProgress(b).started).slice(0, UP_NEXT_MAX);

  if (reading.length === 0 && upNext.length === 0) {
    return <p className="text-muted-foreground">{t.nothing}</p>;
  }
  return (
    <div className="space-y-10">
      {reading.length > 0 && <Shelf title={t.continue} books={reading} onOpen={onOpen} />}
      {upNext.length > 0 && <Shelf title={t.upNext} books={upNext} onOpen={onOpen} />}
    </div>
  );
};
