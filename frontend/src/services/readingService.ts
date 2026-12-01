import type { BookMode } from "@/types/segments";
import { request } from "./listeningService";

export interface HeartbeatBody {
  bookId: string;
  mode: BookMode;
  page: number;
  sessionId?: string;
  /** The reader came back after an idle pause: the server moves the session on without counting the pause. */
  resumed?: boolean;
}

/** Reading-time tracking (spec 2026-12-01). */
export const readingService = {
  /** keepalive lets the request finish while the tab is closing or hidden. */
  heartbeat: (body: HeartbeatBody, { keepalive = false }: { keepalive?: boolean } = {}) =>
    request<{ sessionId: string }>("/reading/heartbeat", { method: "POST", body: JSON.stringify(body), keepalive }),
};
