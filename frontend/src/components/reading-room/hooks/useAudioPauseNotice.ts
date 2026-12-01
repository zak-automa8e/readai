import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/hooks/use-toast";
import type { AudioPause } from "@/types/segments";

export const AUDIO_PAUSED_LABEL = "Audio paused: the voice service is out of credit";

/**
 * The server pauses audio generation when the voice provider is out of credit and says so on its listen,
 * wait and clip answers. This shows the notice once per pause (not once per answer) and tells the player
 * whether audio is paused, so it can say why it is not preparing anything.
 */
export const useAudioPauseNotice = () => {
  const [audioPaused, setAudioPaused] = useState(false);
  const noticeUntilRef = useRef(0);
  const clearTimerRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => () => clearTimeout(clearTimerRef.current), []);

  /** Feed every listen, wait and clip answer. */
  const noteAnswer = useCallback((answer: { audioPause?: AudioPause }) => {
    const pause = answer.audioPause;
    if (!pause) return;
    const holdMs = pause.retryAfterSeconds * 1000;
    setAudioPaused(true);
    clearTimeout(clearTimerRef.current);
    clearTimerRef.current = setTimeout(() => setAudioPaused(false), holdMs);
    if (Date.now() >= noticeUntilRef.current) {
      noticeUntilRef.current = Date.now() + holdMs;
      toast({
        title: "Audio paused",
        description: "The voice service is out of credit. Try again in a few minutes.",
        variant: "destructive",
      });
    }
  }, []);

  return { audioPaused, noteAnswer };
};
