import { BOOK_CATEGORIES, type BookCategory } from "@/services/sharingService";
import { useT } from "@/i18n";
import { cn } from "@/lib/utils";

interface DiscoverFiltersProps {
  category: BookCategory | null;
  onCategory: (value: BookCategory | null) => void;
}

/** Category chips above the Discover grid, the same pill as the Library's filters. */
export function DiscoverFilters({ category, onCategory }: DiscoverFiltersProps) {
  const { dialogs, discover: t } = useT();
  const chip = (value: BookCategory | null, label: string) => (
    <button
      key={value ?? "all"}
      onClick={() => onCategory(value === null || category === value ? null : value)}
      aria-pressed={category === value}
      className={cn(
        "h-[30px] rounded-full border px-3 text-[13px]",
        category === value ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:bg-muted",
      )}
    >
      {label}
    </button>
  );
  return (
    <div className="mb-4 flex flex-wrap gap-1.5">
      {chip(null, t.all)}
      {BOOK_CATEGORIES.map(({ value, label }) => chip(value, dialogs.share.categories[value] ?? label))}
    </div>
  );
}
