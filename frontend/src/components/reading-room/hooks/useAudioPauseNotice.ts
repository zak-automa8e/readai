import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/hooks/use-toast";
import { currentCopy } from "@/i18n";
import type { AudioPause } from "@/types/segments";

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
      const t = currentCopy().reader.player;
      toast({
        title: t.audioPausedTitle,
        description: t.audioPausedBody,
        variant: "destructive",
      });
    }
  }, []);

  return { audioPaused, noteAnswer };
};
