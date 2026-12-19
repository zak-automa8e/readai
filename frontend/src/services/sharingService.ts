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
  /** A narrator option `value`: a persona id or `base:<VoiceId>`. */
  narratorPersonaId?: string;
}

export interface NarratorOption {
  value: string;
  name: string;
  /** Seconds of this voice already voiced for the book. */
  seconds: number;
}

export interface NarratorOptions {
  options: NarratorOption[];
  selected: string | null;
}

export interface SharingState {
  visibility: "public" | "private";
  category: BookCategory | null;
  sharedAt: string | null;
  rightsConfirmedAt: string | null;
}

export const sharingService = {
  /** Owner only: the voices the book can be shared in, with how much of it each has voiced. */
  getNarratorOptions: (bookId: string) => request<NarratorOptions>(`/books/${bookId}/narrator-options`),

  /** Owner only. Going public needs a category and the rights confirmation; the server answers 400 with a message otherwise. */
  setSharing: (bookId: string, update: SharingUpdate) =>
    request<SharingState & { success: boolean }>(`/books/${bookId}/sharing`, {
      method: "PUT",
      body: JSON.stringify(update),
    }),
};
