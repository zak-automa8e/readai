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
  narratorName: string | null;
  /** The pages already voiced in the book's voice; absent when there are none. */
  audio?: { ranges: [number, number][]; seconds: number };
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

export interface BookRating {
  rating: number;
  review: string | null;
  updatedAt: string;
}

export interface BookReview extends BookRating {
  /** The reviewer's display name, null when they have none. */
  reviewer: string | null;
}

export interface ReviewsPage {
  reviews: BookReview[];
  pagination: { page: number; limit: number; hasMore: boolean };
  /** The signed-in reader's own rating of this book. */
  mine: BookRating | null;
}

export type ReportReason = "copyright" | "inappropriate" | "broken" | "other";

export const REVIEW_MAX_LENGTH = 1000;
export const REPORT_NOTE_MAX_LENGTH = 500;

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

  listReviews: (bookId: string, page: number) => request<ReviewsPage>(`/books/public/${bookId}/reviews?page=${page}`),

  setRating: (bookId: string, input: { rating: number; review: string }) =>
    request<{ success: boolean; rating: BookRating }>(`/books/${bookId}/rating`, { method: "PUT", body: JSON.stringify(input) }),

  removeRating: (bookId: string) => request<{ success: boolean }>(`/books/${bookId}/rating`, { method: "DELETE" }),

  reportBook: (bookId: string, input: { reason: ReportReason; note: string }) =>
    request<{ success: boolean }>(`/books/${bookId}/report`, { method: "POST", body: JSON.stringify(input) }),
};
