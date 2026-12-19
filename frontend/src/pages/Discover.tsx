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
import { useT } from "@/i18n";

const Discover = () => {
  const [searchText, setSearchText] = useState("");
  const [category, setCategory] = useState<BookCategory | null>(null);
  const [sort, setSort] = useState<DiscoverSort>("newest");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { books: library } = useBooks();
  const { discover: t } = useT();

  const search = useDebouncedValue(searchText.trim());
  const query = useDiscoverBooks({ search, category, sort });

  const books = useMemo(() => query.data?.pages.flatMap((page) => page.books) ?? [], [query.data]);
  const inLibrary = (book: PublicBook) => book.inLibrary || library.some((b) => b.id === book.id);
  const selected = books.find((book) => book.id === selectedId) ?? null;
  const filtered = Boolean(search || category);

  return (
    <ContentLayout title={t.title} description={t.description}>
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
          <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-x-4 gap-y-5" aria-busy="true">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-[340px] w-full rounded-lg" />
            ))}
          </div>
        ) : query.isError && !query.data ? (
          <div role="alert" className="text-center py-16 space-y-4">
            <p className="text-foreground">{t.loadFailed}</p>
            <Button variant="outline" onClick={() => query.refetch()}>{t.tryAgain}</Button>
          </div>
        ) : books.length === 0 ? (
          <div className="text-center py-16 space-y-3">
            <BookOpen className="h-10 w-10 text-muted-foreground mx-auto" aria-hidden="true" />
            <p className="text-foreground">{filtered ? t.noMatch : t.noneShared}</p>
            {!filtered && <p className="text-sm text-muted-foreground">{t.shareHint}</p>}
          </div>
        ) : (
          <section className="space-y-6">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-x-4 gap-y-5">
              {books.map((book) => (
                <PublicBookCard key={book.id} book={book} inLibrary={inLibrary(book)} onOpen={() => setSelectedId(book.id)} />
              ))}
            </div>
            {query.hasNextPage && (
              <div className="flex justify-center">
                <Button variant="outline" disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
                  {query.isFetchingNextPage && <Loader2 className="h-4 w-4 me-2 animate-spin" aria-hidden="true" />}
                  {t.loadMore}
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
