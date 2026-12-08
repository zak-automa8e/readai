import type { BookMode } from "@/types/segments";
import { authHeaders, request, ListeningApiError } from "./listeningService";

const API_BASE_URL = import.meta.env.VITE_API_URL || "/api";

export interface HeartbeatBody {
  bookId: string;
  mode: BookMode;
  page: number;
  sessionId?: string;
  /** The reader came back after an idle pause: the server moves the session on without counting the pause. */
  resumed?: boolean;
}

export interface ReadingDay {
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  seconds: number;
  readSeconds: number;
  listenSeconds: number;
}

export interface ReadingBookTime {
  bookId: string;
  seconds: number;
  sessions: number;
  lastReadAt: string;
  lastPage: number | null;
}

/** GET /reading/stats: reading and listening time, counted in the viewer's time zone. */
export interface ReadingStats {
  timeZone: string;
  today: { date: string; seconds: number };
  week: { seconds: number };
  totals: { seconds: number; readSeconds: number; listenSeconds: number; sessions: number; averageSessionSeconds: number };
  streak: { current: number; longest: number };
  /** The last `days` days, oldest first, including days with no reading. */
  days: ReadingDay[];
  /** Books with recorded time, most recently read first. */
  books: ReadingBookTime[];
}

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

/** Reading-time tracking (spec 2026-12-01) and its stats. */
export const readingService = {
  /** keepalive lets the request finish while the tab is closing or hidden. */
  heartbeat: (body: HeartbeatBody, { keepalive = false }: { keepalive?: boolean } = {}) =>
    request<{ sessionId: string }>("/reading/heartbeat", { method: "POST", body: JSON.stringify(body), keepalive }),

  getStats: (days = 30) =>
    request<ReadingStats>(`/reading/stats?tz=${encodeURIComponent(timeZone())}&days=${days}`),

  /** Downloads every session as a CSV file. */
  async downloadCsv() {
    const response = await fetch(`${API_BASE_URL}/reading/export?tz=${encodeURIComponent(timeZone())}`, { headers: authHeaders() });
    if (!response.ok) throw new ListeningApiError(response.status, await response.json().catch(() => ({})));
    const url = URL.createObjectURL(await response.blob());
    const link = Object.assign(document.createElement("a"), { href: url, download: `narwi-reading-time-${new Date().toISOString().slice(0, 10)}.csv` });
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};
