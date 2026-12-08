import { useNavigate } from "react-router-dom";
import { BookOpen, Play, Plus } from "lucide-react";
import { ContentLayout } from "@/components/layouts/ContentLayout";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useBooks, type Book } from "@/contexts/BooksContext";
import { readPath } from "@/components/reading-room/hooks/useBookFromUrl";
import { useReadingStats } from "@/hooks/useReadingStats";
import { bookProgress, formatAgo, formatDuration } from "@/lib/readingProgress";

const Cover = ({ book }: { book: Book }) => {
  const src = book.thumbnail_url || book.coverUrl || book.defaultCover;
  return (
    <div className="flex h-16 w-12 flex-shrink-0 items-center justify-center rounded-sm border border-border bg-muted">
      {src ? <img src={src} alt="" className="h-full w-full rounded-sm object-cover" /> : <BookOpen className="h-5 w-5 text-muted-foreground" />}
    </div>
  );
};

/** Home: where you left off, your real reading time, and what you added last. (Merged with the old Dashboard.) */
const Home = () => {
  const navigate = useNavigate();
  const { books, setCurrentBook, libraryLoaded } = useBooks();
  const stats = useReadingStats(7);

  const open = (book: Book) => {
    if (!book.unavailable) setCurrentBook(book); // a greyed book is sent back to the Library with a toast
    navigate(readPath(book.id));
  };

  const available = books.filter((b) => !b.unavailable);
  const inProgress = available.filter((b) => bookProgress(b).started).slice(0, 3); // the library comes most recently read first
  const recent = [...available].sort((a, b) => b.uploadDate.getTime() - a.uploadDate.getTime()).slice(0, 4);
  const time = stats.data;
  const hasTime = Boolean(time && time.totals.seconds > 0);

  if (libraryLoaded && books.length === 0) {
    return (
      <ContentLayout title="Home">
        <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
          <BookOpen className="h-10 w-10 text-muted-foreground" />
          <h2 className="font-serif text-xl font-semibold">Your library is empty</h2>
          <p className="text-muted-foreground">Add a PDF to start reading or listening.</p>
          <Button onClick={() => navigate("/library")} className="gap-2"><Plus className="h-4 w-4" /> Add your first book</Button>
        </div>
      </ContentLayout>
    );
  }

  return (
    <ContentLayout title="Home">
      <div className="mx-auto max-w-5xl space-y-10">
        <section className="space-y-3">
          <h2 className="font-serif text-xl font-semibold">Continue</h2>
          {inProgress.length === 0 ? (
            <p className="text-muted-foreground">Nothing in progress yet. Open a book from your library to start.</p>
          ) : (
            <div className="divide-y divide-border rounded-md border border-border">
              {inProgress.map((book) => {
                const p = bookProgress(book);
                return (
                  <div key={book.id} className="flex items-center gap-4 p-4">
                    <Cover book={book} />
                    <div className="min-w-0 flex-1">
                      <h3 dir="auto" className="truncate font-serif font-medium">{book.title}</h3>
                      {book.author && <p dir="auto" className="truncate text-sm text-muted-foreground">{book.author}</p>}
                      <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
                        {p.percent !== null && <Progress value={p.percent} className="h-1 max-w-xs flex-1" />}
                        <span>Page {p.page}{p.pages ? ` of ${p.pages}` : ""}{book.last_read_at ? ` · ${formatAgo(book.last_read_at)}` : ""}</span>
                      </div>
                    </div>
                    <Button size="sm" onClick={() => open(book)} className="gap-2"><Play className="h-3 w-3" /> Resume</Button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="font-serif text-xl font-semibold">Reading time</h2>
            <button className="text-sm text-primary hover:underline" onClick={() => navigate("/analytics")}>See analytics</button>
          </div>
          {stats.isError ? (
            <p className="text-muted-foreground">Couldn't load your reading time. <button className="text-primary hover:underline" onClick={() => stats.refetch()}>Try again</button></p>
          ) : !time ? (
            <p className="text-muted-foreground">Loading…</p>
          ) : !hasTime ? (
            <p className="text-muted-foreground">No reading recorded yet. Time counts from today whenever you read or listen.</p>
          ) : (
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-4">
              {[
                ["Today", formatDuration(time.today.seconds)],
                ["Last 7 days", formatDuration(time.week.seconds)],
                ["Streak", `${time.streak.current} day${time.streak.current === 1 ? "" : "s"}`],
                ["All time", formatDuration(time.totals.seconds)],
              ].map(([label, value]) => (
                <div key={label} className="bg-background p-4">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="mt-1 font-serif text-xl font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>

        {recent.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="font-serif text-xl font-semibold">Recently added</h2>
              <button className="text-sm text-primary hover:underline" onClick={() => navigate("/library")}>Open library</button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {recent.map((book) => (
                <button key={book.id} onClick={() => open(book)} className="flex items-center gap-3 rounded-md border border-border p-3 text-start transition-colors hover:border-primary/40">
                  <Cover book={book} />
                  <div className="min-w-0">
                    <h3 dir="auto" className="truncate font-serif font-medium">{book.title}</h3>
                    <p className="text-xs text-muted-foreground">Added {book.uploadDate.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" })}</p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </ContentLayout>
  );
};

export default Home;
