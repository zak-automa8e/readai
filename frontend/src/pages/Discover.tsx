import { useMemo, useState } from "react";
import { ArrowUpDown, BookOpen, Loader2, Search, X } from "lucide-react";
import { ContentLayout } from "@/components/layouts/ContentLayout";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useBooks } from "@/contexts/BooksContext";
import type { BookCategory } from "@/services/sharingService";
import type { DiscoverSort, PublicBook } from "@/services/discoverService";
import { DiscoverFilters } from "@/components/discover/DiscoverFilters";
import { PublicBookCard } from "@/components/discover/PublicBookCard";
import { BookDetailSheet } from "@/components/discover/BookDetailSheet";
import { useDebouncedValue, useDiscoverBooks } from "@/components/discover/useDiscoverBooks";
import { useT } from "@/i18n";

const SORTS: DiscoverSort[] = ["newest", "top"];

const Discover = () => {
  const [searchText, setSearchText] = useState("");
  const [category, setCategory] = useState<BookCategory | null>(null);
  const [sort, setSort] = useState<DiscoverSort>("newest");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { books: library } = useBooks();
  const { dir, discover: t } = useT();

  const search = useDebouncedValue(searchText.trim());
  const query = useDiscoverBooks({ search, category, sort });

  const books = useMemo(() => query.data?.pages.flatMap((page) => page.books) ?? [], [query.data]);
  const inLibrary = (book: PublicBook) => book.inLibrary || library.some((b) => b.id === book.id);
  const selected = books.find((book) => book.id === selectedId) ?? null;
  const filtered = Boolean(search || category);

  const toolbar = (
    <>
      <label className="flex h-9 min-w-[220px] items-center gap-2 rounded-md border border-border bg-card px-2.5 text-muted-foreground focus-within:ring-1 focus-within:ring-ring">
        <Search className="h-4 w-4 shrink-0" />
        <input
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder={t.searchPlaceholder}
          aria-label={t.searchLabel}
          className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
        />
        {searchText && <button aria-label={t.clearSearch} onClick={() => setSearchText("")}><X className="h-3.5 w-3.5" /></button>}
      </label>
      <DropdownMenu dir={dir}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className="gap-1.5 font-normal" aria-label={t.sortLabel}>
            <ArrowUpDown className="h-4 w-4" /> {t.sorts[sort]}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuRadioGroup value={sort} onValueChange={(v) => setSort(v as DiscoverSort)}>
            {SORTS.map((key) => <DropdownMenuRadioItem key={key} value={key}>{t.sorts[key]}</DropdownMenuRadioItem>)}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );

  return (
    <ContentLayout title={t.title} description={t.description} actions={toolbar}>
      <DiscoverFilters category={category} onCategory={setCategory} />

      {query.isPending ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-[18px] gap-y-[22px]" aria-busy="true">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="aspect-[3/4] w-full rounded-[3px]" />
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-3 w-3/5" />
            </div>
          ))}
        </div>
      ) : query.isError && !query.data ? (
        <div role="alert" className="flex flex-col items-center gap-2.5 rounded-lg border border-dashed border-border px-4 py-12 text-center text-muted-foreground">
          <p className="text-foreground">{t.loadFailed}</p>
          <Button variant="outline" onClick={() => query.refetch()}>{t.tryAgain}</Button>
        </div>
      ) : books.length === 0 ? (
        <div className="flex flex-col items-center gap-2.5 rounded-lg border border-dashed border-border px-4 py-12 text-center text-muted-foreground">
          <BookOpen className="h-8 w-8" />
          <h3 className="font-serif text-lg font-semibold text-foreground">{filtered ? t.noMatch : t.noneShared}</h3>
          {!filtered && <p>{t.shareHint}</p>}
        </div>
      ) : (
        <section className="space-y-6">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-[18px] gap-y-[22px]">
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

      <BookDetailSheet book={selected} inLibrary={selected ? inLibrary(selected) : false} onClose={() => setSelectedId(null)} />
    </ContentLayout>
  );
};

export default Discover;
