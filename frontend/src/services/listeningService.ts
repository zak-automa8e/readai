import type { AudioCoverage, BookMode, Clip,ClipWait, DailyLimitReached, ListenWindow, PlanUsage, ProcessingStatus, SegmentsPage } from "@/types/segments";

const API_BASE_URL = import.meta.env.VITE_API_URL || "/api";

export const authHeaders = (): Record<string, string> => {
  try {
    const session = JSON.parse(localStorage.getItem("readai_session") || "null");
    if (session?.access_token && session.expires_at > Date.now() / 1000) {
      return { Authorization: `Bearer ${session.access_token}` };
    }
  } catch {
    // No usable session: the request goes out unauthenticated and the API answers 401
  }
  return {};
};

export class ListeningApiError extends Error {
  constructor(public status: number, public body: Record<string, unknown>) {
    super(typeof body.message === "string" ? body.message : `Request failed (${status})`);
  }

  get code() {
    return typeof this.body.error === "string" ? this.body.error : undefined;
  }
}

/** The 403 for the text or audio of a book its owner made private (sharing spec S5). */
export const isBookPrivate = (error: unknown): error is ListeningApiError =>
  error instanceof ListeningApiError && error.code === "BOOK_PRIVATE";

/** A 402 is an answer, not a failure: the caller shows the daily-limit state. */
export type Limited<T> = { ok: true; data: T } | { ok: false; limit: DailyLimitReached };

export async function request<T>(path: string, init: RequestInit & { signal?: AbortSignal } = {}): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...authHeaders(), ...(init.headers || {}) },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new ListeningApiError(response.status, body ?? {});
  return body as T;
}

async function limited<T>(path: string, init: RequestInit = {}): Promise<Limited<T>> {
  try {
    return { ok: true, data: await request<T>(path, init) };
  } catch (error) {
    if (error instanceof ListeningApiError && error.status === 402) {
      return { ok: false, limit: error.body as unknown as DailyLimitReached };
    }
    throw error;
  }
}

/**
 * The listening endpoints of the audio pipeline (spec §4, story 7a). Clip URLs only come from
 * getClip, which counts new clips' seconds toward today's limit; everything else is free.
 */
export const listeningService = {
  getProcessing: (bookId: string) => request<ProcessingStatus>(`/books/${bookId}/processing`),

  /** Read or Listen for this reader; switching to Listen does not start the extraction. */
  setMode: (bookId: string, mode: BookMode) =>
    request<{ mode: BookMode }>(`/books/${bookId}/mode`, { method: "PUT", body: JSON.stringify({ mode }) }),

  startProcessing: (bookId: string, fromPage?: number) =>
    request<{ extractionId: string; status: string }>(`/books/${bookId}/process`, {
      method: "POST",
      body: JSON.stringify(fromPage ? { fromPage } : {}),
    }),

  getSegments: (bookId: string, fromPage: number, limit = 200) =>
    request<SegmentsPage>(`/books/${bookId}/segments?fromPage=${fromPage}&limit=${limit}`),

  /** The pages already voiced in the book's voice; reading it prepares and counts nothing. */
  getCoverage: (bookId: string) => request<AudioCoverage>(`/books/${bookId}/coverage`),

  /**
   * Plan from fromSeq (the rest of that page and the next ones) and queue its audio; or from
   * fromPage when that page has no text yet. Either way the server queues the text ahead (O15).
   */
  listen: (bookId: string, fromSeq: number | null, voicePersonaId: string | null, fromPage?: number) =>
    limited<ListenWindow>(`/books/${bookId}/listen`, {
      method: "POST",
      body: JSON.stringify({
        ...(fromPage ? { fromPage } : { fromSeq }),
        ...(voicePersonaId ? { voicePersonaId } : {}),
      }),
    }),

  /** Held by the server until one of these clips is no longer pending (≤ 25 s). */
  waitForClips: (bookId: string, segmentIds: string[], voiceKey: string, signal?: AbortSignal) =>
    request<ClipWait>(`/books/${bookId}/listen/wait`, {
      method: "POST",
      body: JSON.stringify({ segmentIds, voiceKey }),
      signal,
    }),

  getClip: (bookId: string, segmentId: string, voicePersonaId: string | null) => {
    const query = new URLSearchParams({ bookId });
    if (voicePersonaId) query.set("voicePersonaId", voicePersonaId);
    return limited<Clip>(`/segments/${segmentId}/audio?${query}`);
  },

  /**
   * A short-lived link to the book's PDF (sharing spec story 0). 403 PDF_PRIVATE when the owner
   * made a shared book private again; download is owner-only.
   */
  getPdfLink: (bookId: string, download = false) =>
    request<{ url: string; expiresAt: string | null }>(`/books/${bookId}/pdf${download ? "?download=1" : ""}`),

  /** The plan and today's count; reading it counts nothing. */
  getPlan: () => request<PlanUsage>("/plan"),

  /** Pages of audio prepared past the listener (1-5); text runs one page more. */
  getPagesAhead: async () =>
    (await request<{ user: { listenPagesAhead: number } }>("/auth/profile")).user.listenPagesAhead,

  setPagesAhead: (listenPagesAhead: number) =>
    request<{ listenPagesAhead: number }>("/auth/profile", {
      method: "PUT",
      body: JSON.stringify({ listenPagesAhead }),
    }),

  saveReadingPosition: (bookId: string, lastReadPage: number) =>
    request<unknown>(`/books/${bookId}/progress`, {
      method: "PUT",
      body: JSON.stringify({ last_read_page: lastReadPage }),
    }),
};
