import { usePlayback } from "./ReadingRoomContext";
import { useT } from "@/i18n";

/** The play button's state and wording, shared by the now-playing bar and the mini player. */
export const usePlayControl = () => {
  const playback = usePlayback();
  const { reader: { player: t } } = useT();
  const { isPlaying, isReading, isLoadingPersonas, handleReadPage } = playback;
  const segmentPlayer = playback.kind === "segments" ? playback : null;
  const preparingLabel = segmentPlayer?.audioPaused
    ? t.audioPausedLabel
    : segmentPlayer?.status === "waiting-text" ? t.waitingText : t.preparingAudio;

  return {
    isPlaying,
    isReading,
    preparingLabel,
    label: isReading ? preparingLabel : isPlaying ? t.pause : t.play,
    disabled: isReading || isLoadingPersonas || playback.player === "pending",
    toggle: () => handleReadPage(false),
  };
};
