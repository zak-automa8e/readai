import type { BookCategory } from "@/services/sharingService";

/** The shown name of a category, from the language's own list; `uncategorised` when none is set. */
export const categoryLabel = (category: BookCategory | null, categories: Record<string, string>, uncategorised: string) =>
  (category && categories[category]) || uncategorised;
