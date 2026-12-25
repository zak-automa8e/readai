import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/hooks/use-toast";
import type { BookMode } from "@/types/segments";
import { currentCopy } from "@/i18n";
import { BOOK_NARRATOR_OPTION } from "./useVoiceChoice";
import type { PlayerKind } from "./useBookProcessing";

interface Params {
  firstOpen: boolean;
  mode: BookMode;
  switchMode: (mode: BookMode) => Promise<void>;
  player: PlayerKind;
  isLoadingPersonas: boolean;
  pageNumber: number;
  goToPage: (page: number) => void;
  setVoiceChoice: (voice: string) => void;
  /** Audio is playing or being prepared: the offer is over. */
  active: boolean;
  play: () => void;
}

/**
 * "Listen from page N", offered on a book's first opening: switches this reader to Listen when needed,
 * takes the book's voice, goes to the page and presses play once the segment player can take it.
 */
export const useListenFrom = ({
  firstOpen, mode, switchMode, player, isLoadingPersonas, pageNumber, goToPage, setVoiceChoice, active, play,
}: Params) => {
  const [offered, setOffered] = useState(firstOpen);
  const [target, setTarget] = useState<number | null>(null);
  const playRef = useRef(play);
  playRef.current = play;

  useEffect(() => {
    if (active) setOffered(false);
  }, [active]);

  // Declared after the player's own effects, so its audio element exists by the time this runs
  useEffect(() => {
    if (target === null) return;
    // Turned to another page while waiting: the request is dropped
    if (pageNumber !== target) return setTarget(null);
    if (isLoadingPersonas || player === "pending" || player === "off") return;
    setTarget(null);
    if (player === "segments") playRef.current();
  }, [target, player, isLoadingPersonas, pageNumber]);

  const listenFrom = useCallback(async (page: number) => {
    setOffered(false);
    setVoiceChoice(BOOK_NARRATOR_OPTION);
    goToPage(page);
    setTarget(page);
    if (mode === "listen") return;
    try {
      await switchMode("listen");
    } catch (error) {
      console.warn("Mode switch failed", error);
      setTarget(null);
      setOffered(true);
      const t = currentCopy().reader.room.mode;
      toast({ title: t.failedTitle, description: t.failedBody, variant: "destructive" });
    }
  }, [mode, switchMode, goToPage, setVoiceChoice]);

  return { listenOffered: offered, listenFrom };
};
