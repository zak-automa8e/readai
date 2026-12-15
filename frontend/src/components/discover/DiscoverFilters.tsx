import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BOOK_CATEGORIES, type BookCategory } from "@/services/sharingService";
import type { DiscoverSort } from "@/services/discoverService";
import { useT } from "@/i18n";

interface DiscoverFiltersProps {
  search: string;
  category: BookCategory | null;
  sort: DiscoverSort;
  onSearch: (value: string) => void;
  onCategory: (value: BookCategory | null) => void;
  onSort: (value: DiscoverSort) => void;
}

/** Search box, category chips and the sort choice above the Discover grid. */
export function DiscoverFilters({ search, category, sort, onSearch, onCategory, onSort }: DiscoverFiltersProps) {
  const { dir, dialogs, discover: t } = useT();
  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute start-3 top-3 h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <Input
            placeholder={t.searchPlaceholder}
            aria-label={t.searchLabel}
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            className="ps-10"
          />
        </div>
        <Select dir={dir} value={sort} onValueChange={(value) => onSort(value as DiscoverSort)}>
          <SelectTrigger className="sm:w-40" aria-label={t.sortLabel}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">{t.newest}</SelectItem>
            <SelectItem value="top">{t.top}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant={category === null ? "default" : "outline"} size="sm" className="rounded-md" onClick={() => onCategory(null)}>
          {t.all}
        </Button>
        {BOOK_CATEGORIES.map(({ value, label }) => (
          <Button
            key={value}
            variant={category === value ? "default" : "outline"}
            size="sm"
            className="rounded-md"
            onClick={() => onCategory(category === value ? null : value)}
          >
            {dialogs.share.categories[value] ?? label}
          </Button>
        ))}
      </div>
    </section>
  );
}
