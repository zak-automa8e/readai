import { useCallback, useEffect, useRef } from "react";
import type { BookMode } from "@/types/segments";
import { ListeningApiError } from "@/services/listeningService";
import { readingService } from "@/services/readingService";

const PING_MS = 60_000;
/** Without audio, reading counts for this long after the last scroll, click, key or page turn. */
const ACTIVE_WINDOW_MS = 2 * 60_000;
/** The most the server credits one ping (spec section 3). */
const MAX_CREDIT_MS = 75_000;
/** Two pings closer than this are one (play + click, hidden + pagehide). */
const MIN_GAP_MS = 5_000;
/** Lets a restored page land before the first ping of a newly opened book. */
const OPEN_DELAY_MS = 300;

const ACTIVITY_EVENTS = ["scroll", "click", "keydown", "pointerdown", "pointermove", "wheel", "touchstart"] as const;

interface Target {
  bookId: string;
  mode: BookMode;
  page: number;
}

interface Options {
  bookId: string | undefined;
  mode: BookMode;
  page: number;
  /** Audio is playing, in either player. Counts with the tab hidden. */
  playing: boolean;
  /** The reader is on screen. Off it (mini player) only audio counts: browsing is not reading. */
  onReader?: boolean;
}

/**
 * Reports active reading and listening time (spec 2026-12-01): every minute while the reader is
 * active, when they become active, and as the tab is hidden or left. Silent: a failure is logged
 * once at debug level; a 403 stops pinging for that book.
 */
export function useReadingHeartbeat({ bookId, mode, page, playing, onReader = true }: Options) {
  const latest = useRef({ bookId, mode, page, playing, onReader });
  latest.current = { bookId, mode, page, playing, onReader };

  const lastActivityRef = useRef(Date.now());
  const lastPingRef = useRef(0);
  const pageSeenRef = useRef(page);
  const sessionRef = useRef<{ bookId: string; mode: BookMode; id: string } | null>(null);
  const blockedBookRef = useRef<string | null>(null);
  /** One per opened book and mode; a reply from an earlier one is ignored. */
  const epochRef = useRef(0);
  const inflightRef = useRef<number | null>(null);
  const warnedRef = useRef(false);

  const recentlyActive = useCallback(
    () =>
      latest.current.playing || (latest.current.onReader && Date.now() - lastActivityRef.current < ACTIVE_WINDOW_MS),
    []
  );
  const isActive = useCallback(() => document.visibilityState === "visible" ? recentlyActive() : latest.current.playing, [recentlyActive]);

  const send = useCallback((target: Target, { keepalive = false, resumed = false } = {}) => {
    if (blockedBookRef.current === target.bookId) return;
    const epoch = epochRef.current;
    if (inflightRef.current === epoch) return;
    const now = Date.now();
    if (now - lastPingRef.current < MIN_GAP_MS) return;
    lastPingRef.current = now;
    inflightRef.current = epoch;

    const session = sessionRef.current;
    const sessionId = session && session.bookId === target.bookId && session.mode === target.mode ? session.id : undefined;
    readingService
      .heartbeat({ ...target, sessionId, ...(resumed && sessionId ? { resumed: true } : {}) }, { keepalive })
      .then(({ sessionId: id }) => {
        if (epochRef.current === epoch) sessionRef.current = { bookId: target.bookId, mode: target.mode, id };
      })
      .catch((error: unknown) => {
        if (error instanceof ListeningApiError && error.status === 403) {
          blockedBookRef.current = target.bookId;
        } else if (!warnedRef.current) {
          warnedRef.current = true;
          console.debug("Reading-time ping failed", error);
        }
      })
      .finally(() => {
        if (inflightRef.current === epoch) inflightRef.current = null;
      });
  }, []);

  const sendLatest = useCallback((options: { keepalive?: boolean; resumed?: boolean } = {}) => {
    const { bookId: id, mode: m, page: p } = latest.current;
    if (id) send({ bookId: id, mode: m, page: p }, options);
  }, [send]);

  // A new book or mode is a new session: ping soon and every minute, and settle the one that ends
  useEffect(() => {
    if (!bookId) return undefined;
    epochRef.current += 1;
    if (blockedBookRef.current !== bookId) blockedBookRef.current = null;
    lastPingRef.current = 0;
    lastActivityRef.current = Date.now();
    const opened = window.setTimeout(() => isActive() && sendLatest(), OPEN_DELAY_MS);
    const timer = window.setInterval(() => isActive() && sendLatest(), PING_MS);
    return () => {
      window.clearTimeout(opened);
      window.clearInterval(timer);
      if (lastPingRef.current > 0 && recentlyActive()) send({ bookId, mode, page: pageSeenRef.current }, { keepalive: true });
    };
  }, [bookId, mode, isActive, recentlyActive, send, sendLatest]);

  // The reader did something. Coming back after a pause pings at once, marked as resumed so the pause is not counted.
  const markActive = useCallback(() => {
    if (!latest.current.onReader) return;
    const wasActive = isActive();
    lastActivityRef.current = Date.now();
    if (!wasActive) sendLatest({ resumed: true });
  }, [isActive, sendLatest]);

  // Scroll, click, key, pointer
  useEffect(() => {
    const options = { capture: true, passive: true };
    ACTIVITY_EVENTS.forEach((type) => document.addEventListener(type, markActive, options));
    return () => ACTIVITY_EVENTS.forEach((type) => document.removeEventListener(type, markActive, options));
  }, [markActive]);

  // A page turn is activity too, and so is coming back to the reader
  useEffect(() => {
    pageSeenRef.current = page;
    markActive();
  }, [page, onReader, markActive]);

  // Audio starting or stopping: report the stretch so far, even in a hidden tab
  const wasPlayingRef = useRef(playing);
  useEffect(() => {
    if (wasPlayingRef.current === playing) return;
    wasPlayingRef.current = playing;
    // Pressing play after a long quiet stretch is a resume; within a minute of the last ping it is not
    const resumed = playing && Date.now() - lastPingRef.current >= MAX_CREDIT_MS;
    sendLatest({ keepalive: document.visibilityState === "hidden", resumed });
  }, [playing, sendLatest]);

  // Hiding or leaving the tab: a last ping that survives the page going away
  useEffect(() => {
    const flush = () => {
      if (recentlyActive()) sendLatest({ keepalive: true });
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
    };
  }, [recentlyActive, sendLatest]);
}
