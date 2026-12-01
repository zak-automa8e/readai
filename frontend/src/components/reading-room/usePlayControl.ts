import { usePlayback } from "./ReadingRoomContext";
import { AUDIO_PAUSED_LABEL } from "./hooks/useAudioPauseNotice";

/** The play button's state and wording, shared by the now-playing bar and the mini player. */
export const usePlayControl = () => {
  const playback = usePlayback();
  const { isPlaying, isReading, isLoadingPersonas, handleReadPage } = playback;
  const segmentPlayer = playback.kind === "segments" ? playback : null;
  const preparingLabel = segmentPlayer?.audioPaused
    ? AUDIO_PAUSED_LABEL
    : segmentPlayer?.status === "waiting-text" ? "Waiting for this page's text" : "Preparing the audio";

  return {
    isPlaying,
    isReading,
    preparingLabel,
    label: isReading ? preparingLabel : isPlaying ? "Pause" : "Play",
    disabled: isReading || isLoadingPersonas || playback.player === "pending",
    toggle: () => handleReadPage(false),
  };
};
