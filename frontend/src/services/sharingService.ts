import { request } from "@/services/listeningService";

export const BOOK_CATEGORIES = [
  { value: "fiction", label: "Fiction" },
  { value: "non_fiction", label: "Non-fiction" },
  { value: "religion", label: "Religion" },
  { value: "history", label: "History" },
  { value: "science", label: "Science" },
  { value: "self_help", label: "Self-help" },
  { value: "children", label: "Children" },
  { value: "education", label: "Education" },
  { value: "other", label: "Other" },
] as const;

export type BookCategory = (typeof BOOK_CATEGORIES)[number]["value"];

export interface SharingUpdate {
  visibility: "public" | "private";
  category?: BookCategory;
  rightsConfirmed?: boolean;
}

export interface SharingState {
  visibility: "public" | "private";
  category: BookCategory | null;
  sharedAt: string | null;
  rightsConfirmedAt: string | null;
}

export const sharingService = {
  /** Owner only. Going public needs a category and the rights confirmation; the server answers 400 with a message otherwise. */
  setSharing: (bookId: string, update: SharingUpdate) =>
    request<SharingState & { success: boolean }>(`/books/${bookId}/sharing`, {
      method: "PUT",
      body: JSON.stringify(update),
    }),
};
