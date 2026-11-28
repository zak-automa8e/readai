import { request } from "@/services/listeningService";
import type { BookCategory } from "@/services/sharingService";
import type { BookMode } from "@/types/segments";

export type DiscoverSort = "newest" | "top";

export interface PublicBook {
  id: string;
  title: string;
  author: string | null;
  description: string | null;
  thumbnailUrl: string | null;
  totalPages: number | null;
  category: BookCategory | null;
  /** The mode a reader starts in. */
  mode: BookMode;
  sharedBy: string | null;
  sharedAt: string | null;
  ratingAvg: number | null;
  ratingCount: number;
  inLibrary: boolean;
}

export interface PublicBooksPage {
  books: PublicBook[];
  pagination: { page: number; limit: number; hasMore: boolean };
}

export interface DiscoverQuery {
  search: string;
  category: BookCategory | null;
  sort: DiscoverSort;
}

export const PAGE_SIZE = 12;

export const discoverService = {
  listPublicBooks: ({ search, category, sort }: DiscoverQuery, page: number) => {
    const params = new URLSearchParams({ sort, page: String(page), limit: String(PAGE_SIZE) });
    if (search) params.set("search", search);
    if (category) params.set("category", category);
    return request<PublicBooksPage>(`/books/public?${params}`);
  },

  /** Puts a public book in the signed-in reader's library. */
  addToLibrary: (bookId: string) =>
    request<{ success: boolean }>(`/books/${bookId}/add-to-library`, { method: "POST", body: JSON.stringify({}) }),
};
