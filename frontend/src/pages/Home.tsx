import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { BookOpen, Plus } from "lucide-react";
import { ContentLayout } from "@/components/layouts/ContentLayout";
import { Button } from "@/components/ui/button";
import { AddBookModal } from "@/components/AddBookModal";
import { HomeShelves } from "@/components/home/HomeShelves";
import { HomeWeekPanel } from "@/components/home/HomeWeekPanel";
import { useBooks, type Book } from "@/contexts/BooksContext";
import { useT } from "@/i18n";
import { readPath } from "@/components/reading-room/hooks/useBookFromUrl";

/** Home: the books to pick up, and how the last five weeks of reading went. */
const Home = () => {
  const navigate = useNavigate();
  const { home: t } = useT();
  const { books, setCurrentBook, libraryLoaded } = useBooks();
  const [addOpen, setAddOpen] = useState(false);

  const open = (book: Book) => {
    if (!book.unavailable) setCurrentBook(book); // a greyed book is sent back to the Library with a toast
    navigate(readPath(book.id));
  };

  const addButton = <Button onClick={() => setAddOpen(true)} className="gap-1.5"><Plus className="h-4 w-4" /> {t.addBook}</Button>;
  const empty = libraryLoaded && books.length === 0;

  return (
    <ContentLayout title={t.title} actions={addButton}>
      {empty ? (
        <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
          <BookOpen className="h-10 w-10 text-muted-foreground" />
          <h2 className="font-serif text-xl font-semibold">{t.emptyTitle}</h2>
          <p className="text-muted-foreground">{t.emptyBody}</p>
          <Button onClick={() => setAddOpen(true)} className="gap-2"><Plus className="h-4 w-4" /> {t.addFirst}</Button>
        </div>
      ) : (
        <div className="grid gap-7 lg:grid-cols-[1fr_300px] lg:items-start">
          <div className="order-2 lg:order-1"><HomeShelves books={books} onOpen={open} /></div>
          <div className="order-1 lg:sticky lg:top-0 lg:order-2"><HomeWeekPanel /></div>
        </div>
      )}
      <AddBookModal isOpen={addOpen} onClose={() => setAddOpen(false)} />
    </ContentLayout>
  );
};

export default Home;
