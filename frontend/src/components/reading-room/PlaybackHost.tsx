import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import { useBooks } from "@/contexts/BooksContext";
import { ReadingRoomProvider } from "./ReadingRoomContext";
import { ReadingRoom } from "./ReadingRoom";
import { MiniPlayer } from "./MiniPlayer";
import { PlaybackHostContext, usePlaybackHost, type PlaybackHostValue } from "./playbackHostContext";

/** The reading room is drawn here, inside the reader's layout. */
export const ReaderSlot = () => {
  const { setSlot } = usePlaybackHost();
  return <div ref={setSlot} className="h-full w-full" />;
};

/** The row under the page content where the mini player docks. */
export const MiniPlayerDock = () => {
  const { setDockSlot } = usePlaybackHost();
  return <div ref={setDockSlot} className="shrink-0" />;
};

const Surface = () => {
  const { onReader, slot, dockSlot } = usePlaybackHost();
  // A page without the app layout (no dock) still gets the bar, fixed along the bottom
  if (!onReader) return dockSlot ? createPortal(<MiniPlayer />, dockSlot) : <MiniPlayer floating />;
  return slot ? createPortal(<ReadingRoom />, slot) : null;
};

/**
 * Owns the open book's reading room outside the routes, so audio survives leaving the reader.
 * The room is mounted while the address is the reader, and after leaving it only if audio was
 * playing or being prepared at that moment ("carried"): then the mini player shows on every other
 * page. Leaving while paused unmounts the room, which stops its audio, timers and requests. The page
 * tree is a sibling of the room, so closing the mini player never remounts the page behind it.
 */
export const PlaybackHost = ({ children }: { children: ReactNode }) => {
  const onReader = useLocation().pathname === "/read";
  const { currentBook } = useBooks();
  const playingRef = useRef(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [dockSlot, setDockSlot] = useState<HTMLElement | null>(null);
  /** The book kept playing since the reader was left. */
  const [carriedId, setCarriedId] = useState<string | null>(null);

  // Decided in the render where the address changes, so the room is never mounted for a frame it should not be
  const [wasOnReader, setWasOnReader] = useState(onReader);
  if (wasOnReader !== onReader) {
    setWasOnReader(onReader);
    setCarriedId(!onReader && playingRef.current && currentBook ? currentBook.id : null);
  }

  const reportPlaying = useCallback((playing: boolean) => {
    playingRef.current = playing;
  }, []);
  const close = useCallback(() => setCarriedId(null), []);

  const carried = currentBook !== null && carriedId === currentBook.id;
  const active = currentBook !== null && (onReader || carried);

  const value = useMemo<PlaybackHostValue>(
    () => ({ onReader, slot, setSlot, dockSlot, setDockSlot, reportPlaying, close, dockOpen: carried && !onReader }),
    [onReader, slot, dockSlot, reportPlaying, close, carried]
  );

  return (
    <PlaybackHostContext.Provider value={value}>
      {children}
      {/* Keyed by book so page, playback and pane state never carry over from another book. */}
      {active && (
        <ReadingRoomProvider key={currentBook.id}>
          <Surface />
        </ReadingRoomProvider>
      )}
    </PlaybackHostContext.Provider>
  );
};
