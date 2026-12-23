import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/hooks/use-toast";
import type { Book } from "@/contexts/BooksContext";
import { isBookPrivate, listeningService } from "@/services/listeningService";
import type { BookMode, ProcessingStatus } from "@/types/segments";
import { currentCopy } from "@/i18n";

/**
 * Which player a book gets: Listen-mode books get the segment player from the start (it shows
 * "preparing" until page 1 is ready, so playback never switches players mid-book); Listen books
 * that cannot be extracted keep the page player; Read-mode books get none (spec O1).
 */
export type PlayerKind = "pending" | "segments" | "legacy" | "off";

const POLL_UNTIL_READY_MS = 3000;
const POLL_WHILE_RUNNING_MS = 15000;
const RETRY_MS = 5000;
const POLL_AT_PAGE_LIMIT_MS = 60000;

const isRunning = (status: ProcessingStatus) => status.status === "running" || status.status === "queued";

/**
 * Reads a book's extraction status on open, starts (or resumes) the extraction of a Listen-mode
 * book that has none or stopped part way, and follows it while it runs: every 3 s until page 1 is
 * ready, then every 15 s so new pages' text shows up. A Read-mode book asks nothing; switching it
 * to Listen runs all of this, as an open would. `onModeKnown` reports the server's answer when it
 * differs from the library's (switched on another device). Text is prepared a few pages at a time
 * as the listener moves on (O15), so `follow` asks again now and every 3 s while those pages run.
 */
export const useBookProcessing = (book: Book | null, onModeKnown: (mode: BookMode) => void) => {
  const [status, setStatus] = useState<ProcessingStatus | null>(null);
  const [player, setPlayer] = useState<PlayerKind>("pending");
  const bookId = book?.id;
  const mode: BookMode = book?.mode ?? "read";
  const onModeKnownRef = useRef(onModeKnown);
  onModeKnownRef.current = onModeKnown;
  const followRef = useRef(() => {});
  const follow = useCallback(() => followRef.current(), []);

  useEffect(() => {
    if (!bookId) return;
    if (mode === "read") {
      setStatus(null);
      setPlayer("off");
      return;
    }
    let cancelled = false;
    let timer = 0;
    let started = false;
    let seen = false;
    // The player waits for pages being prepared: poll fast until the extraction stops running
    let closely = false;
    // Stopped by the daily page limit: ask to continue once it is lifted
    let limited = false;
    const sayLimit = () => {
      const t = currentCopy().reader.view.toasts;
      toast({ title: t.pagesLimitTitle, description: t.pagesLimitBody, variant: "destructive" });
    };
    setStatus(null);
    setPlayer("pending");

    const schedule = (ms: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(tick, ms);
    };
    followRef.current = () => {
      if (cancelled) return;
      closely = true;
      schedule(0);
    };

    async function tick() {
      let current: ProcessingStatus;
      try {
        current = await listeningService.getProcessing(bookId!);
      } catch (error) {
        if (cancelled) return;
        // Never answered: keep the book usable with the page player
        if (!seen) setPlayer("legacy");
        console.warn("Processing status failed", error);
        schedule(RETRY_MS);
        return;
      }
      if (cancelled) return;
      seen = true;

      if (current.bookMode !== "listen") {
        setStatus(current);
        setPlayer("off");
        onModeKnownRef.current(current.bookMode);
        return;
      }

      if (current.pagesLimit) {
        if (!limited) sayLimit();
        limited = true;
        started = false;
        setStatus(current);
        setPlayer("segments");
        schedule(POLL_AT_PAGE_LIMIT_MS);
        return;
      }

      const stalled = current.status === "running" && (limited || current.pagesDone === 0);
      if (!started && (current.status === "none" || current.status === "partial" || stalled)) {
        started = true;
        try {
          await listeningService.startProcessing(bookId!);
          if (current.status === "none") {
            toast({ title: currentCopy().reader.view.toasts.preparingTitle, description: currentCopy().reader.view.toasts.preparingBody });
          }
          if (cancelled) return;
          setPlayer("segments");
          schedule(0);
          return;
        } catch (error) {
          if (cancelled) return;
          console.warn("Could not start processing", error);
          if (isBookPrivate(error)) toast({ title: currentCopy().reader.view.toasts.bookPrivate, description: error.message, variant: "destructive" });
          if ((error as { code?: string }).code === "PAGES_DAILY_LIMIT_REACHED") sayLimit();
          setStatus(current);
          // No extraction can start (e.g. no PDF): the page player still works
          if (current.status === "none") setPlayer("legacy");
          else setPlayer("segments");
          return;
        }
      }

      setStatus(current);
      setPlayer("segments");
      if (!isRunning(current)) {
        closely = false;
        return;
      }
      schedule(current.mode === "segments" && !closely ? POLL_WHILE_RUNNING_MS : POLL_UNTIL_READY_MS);
    }

    void tick();
    return () => {
      cancelled = true;
      followRef.current = () => {};
      window.clearTimeout(timer);
    };
  }, [bookId, mode]);

  return { processing: status, player, follow };
};
