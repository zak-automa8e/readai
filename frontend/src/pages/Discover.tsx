import { useMemo, useState } from "react";
import { BookOpen, Loader2 } from "lucide-react";
import { ContentLayout } from "@/components/layouts/ContentLayout";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useBooks } from "@/contexts/BooksContext";
import type { BookCategory } from "@/services/sharingService";
import type { DiscoverSort, PublicBook } from "@/services/discoverService";
import { DiscoverFilters } from "@/components/discover/DiscoverFilters";
import { PublicBookCard } from "@/components/discover/PublicBookCard";
import { BookDetailSheet } from "@/components/discover/BookDetailSheet";
import { useDebouncedValue, useDiscoverBooks } from "@/components/discover/useDiscoverBooks";

const Discover = () => {
  const [searchText, setSearchText] = useState("");
  const [category, setCategory] = useState<BookCategory | null>(null);
  const [sort, setSort] = useState<DiscoverSort>("newest");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { books: library } = useBooks();

  const search = useDebouncedValue(searchText.trim());
  const query = useDiscoverBooks({ search, category, sort });

  const books = useMemo(() => query.data?.pages.flatMap((page) => page.books) ?? [], [query.data]);
  const inLibrary = (book: PublicBook) => book.inLibrary || library.some((b) => b.id === book.id);
  const selected = books.find((book) => book.id === selectedId) ?? null;
  const filtered = Boolean(search || category);

  return (
    <ContentLayout title="Discover" description="Books other readers have shared">
      <div className="space-y-8">
        <DiscoverFilters
          search={searchText}
          category={category}
          sort={sort}
          onSearch={setSearchText}
          onCategory={setCategory}
          onSort={setSort}
        />

        {query.isPending ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6" aria-busy="true">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-80 w-full rounded-lg" />
            ))}
          </div>
        ) : query.isError && !query.data ? (
          <div role="alert" className="text-center py-16 space-y-4">
            <p className="text-foreground">Shared books could not be loaded.</p>
            <Button variant="outline" onClick={() => query.refetch()}>Try again</Button>
          </div>
        ) : books.length === 0 ? (
          <div className="text-center py-16 space-y-3">
            <BookOpen className="h-10 w-10 text-muted-foreground mx-auto" aria-hidden="true" />
            <p className="text-foreground">{filtered ? "No shared books match your search." : "No books have been shared yet."}</p>
            {!filtered && <p className="text-sm text-muted-foreground">Share one of yours from the Library.</p>}
          </div>
        ) : (
          <section className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {books.map((book) => (
                <PublicBookCard key={book.id} book={book} inLibrary={inLibrary(book)} onOpen={() => setSelectedId(book.id)} />
              ))}
            </div>
            {query.hasNextPage && (
              <div className="flex justify-center">
                <Button variant="outline" disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
                  {query.isFetchingNextPage && <Loader2 className="h-4 w-4 me-2 animate-spin" aria-hidden="true" />}
                  Load more
                </Button>
              </div>
            )}
          </section>
        )}
      </div>

      <BookDetailSheet book={selected} inLibrary={selected ? inLibrary(selected) : false} onClose={() => setSelectedId(null)} />
    </ContentLayout>
  );
};

export default Discover;
