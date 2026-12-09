import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpDown, BookOpen, LayoutGrid, List, Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useBooks, Book } from "@/contexts/BooksContext";
import { readPath } from "@/components/reading-room/hooks/useBookFromUrl";
import { usePlaybackHost } from "@/components/reading-room/playbackHostContext";
import { EditBookModal } from "@/components/EditBookModal";
import { AddBookModal } from "@/components/AddBookModal";
import { ShareDialog } from "@/components/library/ShareDialog";
import { ContentLayout } from "@/components/layouts/ContentLayout";
import { BookListRow, BookTile } from "@/components/library/LibraryBookItems";
import { LibraryContinue } from "@/components/library/LibraryContinue";
import { bookProgress } from "@/lib/readingProgress";
import { cn } from "@/lib/utils";

type Filter = "all" | "reading" | "new" | "shared";
type Sort = "read" | "added" | "title" | "author";
const SORTS: Record<Sort, string> = { read: "Recently read", added: "Recently added", title: "Title", author: "Author" };
const time = (iso?: string) => (iso ? Date.parse(iso) : 0);

/** Library (design A, owner 12-08): one toolbar, a Continue strip while nothing plays, then the shelf. */
export default function Library() {
  const { books, removeBook, setCurrentBook, updateBook, loading, libraryLoaded } = useBooks();
  const { dockOpen } = usePlaybackHost();
  const navigate = useNavigate();

  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [confirmDeleteBook, setConfirmDeleteBook] = useState<Book | null>(null);
  const [sharingBookId, setSharingBookId] = useState<string | null>(null);
  const sharingBook = books.find((b) => b.id === sharingBookId);
  const [addOpen, setAddOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("read");
  const [view, setView] = useState<"grid" | "list">("grid");

  const open = (book: Book) => {
    if (book.unavailable) return; // a greyed card only offers Remove from library
    setCurrentBook(book);
    navigate(readPath(book.id));
  };

  const started = (b: Book) => !b.unavailable && bookProgress(b).started;
  const inProgress = books.filter(started).sort((a, b) => time(b.last_read_at) - time(a.last_read_at));
  const counts = {
    all: books.length,
    reading: inProgress.length,
    new: books.filter((b) => !b.unavailable && !bookProgress(b).started).length,
    shared: books.filter((b) => !b.is_owner).length,
  };

  const q = query.trim().toLowerCase();
  const shown = books
    .filter((b) => !q || b.title.toLowerCase().includes(q) || (b.author || "").toLowerCase().includes(q))
    .filter((b) => filter === "all" || (filter === "reading" ? started(b) : filter === "new" ? !b.unavailable && !started(b) : !b.is_owner))
    .sort((a, b) => {
      if (sort === "title") return a.title.localeCompare(b.title);
      if (sort === "author") return (a.author || "").localeCompare(b.author || "");
      if (sort === "added") return b.uploadDate.getTime() - a.uploadDate.getTime();
      return time(b.last_read_at) - time(a.last_read_at) || b.uploadDate.getTime() - a.uploadDate.getTime();
    });

  const addButton = (
    <Button onClick={() => setAddOpen(true)} className="gap-1.5"><Plus className="h-4 w-4" /> Add book</Button>
  );

  const toolbar = books.length > 0 && (
    <>
      <label className="flex h-9 min-w-[220px] items-center gap-2 rounded-md border border-border bg-card px-2.5 text-muted-foreground focus-within:ring-1 focus-within:ring-ring">
        <Search className="h-4 w-4 shrink-0" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search title or author" className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground" />
        {query && <button aria-label="Clear search" onClick={() => setQuery("")}><X className="h-3.5 w-3.5" /></button>}
      </label>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className="gap-1.5 font-normal"><ArrowUpDown className="h-4 w-4" /> {SORTS[sort]}</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuRadioGroup value={sort} onValueChange={(v) => setSort(v as Sort)}>
            {Object.entries(SORTS).map(([key, label]) => <DropdownMenuRadioItem key={key} value={key}>{label}</DropdownMenuRadioItem>)}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <div className="inline-flex overflow-hidden rounded-md border border-border" role="group" aria-label="View">
        {([["grid", LayoutGrid], ["list", List]] as const).map(([key, Icon]) => (
          <button key={key} aria-label={key === "grid" ? "Grid view" : "List view"} aria-pressed={view === key} onClick={() => setView(key)}
            className={cn("flex h-9 w-9 items-center justify-center text-muted-foreground", view === key && "bg-muted text-foreground")}>
            <Icon className="h-4 w-4" />
          </button>
        ))}
      </div>
      {addButton}
    </>
  );

  const chip = (key: Filter, label: string) => (
    <button key={key} onClick={() => setFilter(key)} aria-pressed={filter === key}
      className={cn("h-[30px] rounded-full border px-3 text-[13px]",
        filter === key ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:bg-muted")}>
      {label} <span className="ms-1 tabular-nums opacity-70">{counts[key]}</span>
    </button>
  );

  const itemProps = (book: Book) => ({
    book, loading,
    onOpen: () => open(book),
    onEdit: () => setEditingBook(book),
    onShare: () => setSharingBookId(book.id),
    onDelete: () => setConfirmDeleteBook(book),
  });

  return (
    <ContentLayout
      title="Library"
      description={books.length > 0 ? `${books.length} book${books.length === 1 ? "" : "s"}${inProgress.length ? ` · ${inProgress.length} in progress` : ""}` : undefined}
      actions={toolbar || (libraryLoaded ? addButton : null)}
    >
      {libraryLoaded && books.length === 0 ? (
        <div className="flex min-h-[50vh] flex-col items-center justify-center gap-2.5 rounded-lg border border-dashed border-border p-12 text-center text-muted-foreground">
          <BookOpen className="h-8 w-8" />
          <h3 className="font-serif text-lg font-semibold text-foreground">Your library is empty</h3>
          <p>Add a PDF to read it, or to have it read to you.</p>
          <Button onClick={() => setAddOpen(true)} className="mt-2 gap-1.5"><Plus className="h-4 w-4" /> Add your first book</Button>
        </div>
      ) : (
        <>
          {!dockOpen && inProgress.length > 0 && !q && filter === "all" && (
            <LibraryContinue books={inProgress.slice(0, 4)} onOpen={open} />
          )}
          {books.length > 0 && (
            <div className="mb-4 flex flex-wrap gap-1.5">
              {chip("all", "All")}{chip("reading", "In progress")}{chip("new", "Not started")}{counts.shared > 0 && chip("shared", "Shared with me")}
            </div>
          )}
          {shown.length === 0 && books.length > 0 ? (
            <div className="flex flex-col items-center gap-2.5 rounded-lg border border-dashed border-border px-4 py-12 text-center text-muted-foreground">
              <h3 className="font-serif text-lg font-semibold text-foreground">No books match</h3>
              <Button variant="outline" onClick={() => { setQuery(""); setFilter("all"); }}>Clear search and filter</Button>
            </div>
          ) : view === "grid" ? (
            <section className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-[18px] gap-y-[22px]">
              {shown.map((book) => <BookTile key={book.id} {...itemProps(book)} />)}
            </section>
          ) : (
            <section className="border-t border-border">
              {shown.map((book) => <BookListRow key={book.id} {...itemProps(book)} />)}
            </section>
          )}
        </>
      )}

      {editingBook && (
        <EditBookModal book={editingBook} isOpen onClose={() => setEditingBook(null)}
          onSave={async (updates) => { await updateBook(editingBook.id, updates); setEditingBook(null); }} />
      )}

      {sharingBook && <ShareDialog key={sharingBook.id} book={sharingBook} onClose={() => setSharingBookId(null)} />}

      {confirmDeleteBook && (
        <Dialog open onOpenChange={() => setConfirmDeleteBook(null)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{confirmDeleteBook.is_owner ? "Delete book" : "Remove from library"}</DialogTitle>
            </DialogHeader>
            <p className="mb-4">
              {confirmDeleteBook.is_owner ? (
                <>Delete <span dir="auto" className="font-semibold">{confirmDeleteBook.title}</span>? The PDF and its audio are removed. Anyone who added it keeps a greyed card saying you deleted it.</>
              ) : (
                <>Remove <span dir="auto" className="font-semibold">{confirmDeleteBook.title}</span> from your library? The owner keeps the book.</>
              )}
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setConfirmDeleteBook(null)} disabled={loading}>Cancel</Button>
              <Button variant="destructive" disabled={loading}
                onClick={async () => { await removeBook(confirmDeleteBook.id); setConfirmDeleteBook(null); }}>
                {confirmDeleteBook.is_owner ? "Delete" : "Remove"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      <AddBookModal isOpen={addOpen} onClose={() => setAddOpen(false)} />
    </ContentLayout>
  );
}
