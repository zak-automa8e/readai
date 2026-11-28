import { BOOK_CATEGORIES, type BookCategory } from "@/services/sharingService";

export const categoryLabel = (category: BookCategory | null) =>
  BOOK_CATEGORIES.find((c) => c.value === category)?.label ?? "Uncategorised";
