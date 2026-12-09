import { createContext, useContext } from "react";

export interface PlaybackHostValue {
  /** The address is the reader (/read). */
  onReader: boolean;
  /** Where the reading room is drawn while the address is the reader. */
  slot: HTMLElement | null;
  setSlot: (element: HTMLElement | null) => void;
  /** Where the mini player docks: a row under the page content, beside the sidebar. */
  dockSlot: HTMLElement | null;
  setDockSlot: (element: HTMLElement | null) => void;
  /** The room reports whether audio is playing or being prepared; leaving the reader keeps it only if so. */
  reportPlaying: (playing: boolean) => void;
  /** Stops the carried audio and hides the mini player. */
  close: () => void;
  /** The mini player is showing on this page (a book kept playing after leaving the reader). */
  dockOpen: boolean;
}

export const PlaybackHostContext = createContext<PlaybackHostValue | undefined>(undefined);

export const usePlaybackHost = () => {
  const context = useContext(PlaybackHostContext);
  if (!context) throw new Error("usePlaybackHost must be used within PlaybackHost");
  return context;
};
