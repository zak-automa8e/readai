import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Plays one recorded clip from /guide and reports how far through it the voice is (0 to 1, per
 * animation frame), so the letter can mark the word being said. Starting a clip stops the last one.
 */
export const useClip = () => {
  const audio = useRef<HTMLAudioElement | null>(null);
  const frame = useRef(0);
  const [progress, setProgress] = useState(1);
  const [playing, setPlaying] = useState(false);

  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current);
    const clip = audio.current;
    audio.current = null;
    if (clip) {
      clip.onended = null;
      clip.onerror = null;
      clip.pause();
    }
    setPlaying(false);
    setProgress(1);
  }, []);

  const play = useCallback((id: string) => {
    stop();
    const clip = new Audio(`/guide/${id}.mp3`);
    audio.current = clip;
    const tick = () => {
      if (audio.current !== clip) return;
      if (clip.duration) setProgress(Math.min(clip.currentTime / clip.duration, 1));
      frame.current = requestAnimationFrame(tick);
    };
    clip.onended = () => stop();
    clip.onerror = () => stop();
    setProgress(0);
    setPlaying(true);
    // Blocked without a tap first (a reload): the speaker button plays it
    clip.play().then(() => { frame.current = requestAnimationFrame(tick); }).catch(() => {
      if (audio.current === clip) stop();
    });
  }, [stop]);

  useEffect(() => stop, [stop]);

  return { progress, playing, play, stop };
};

/** Plays a clip to its end and resolves; used for the line spoken as the page turns, which outlives /welcome. */
export const playToEnd = (id: string) =>
  new Promise<void>((resolve) => {
    const clip = new Audio(`/guide/${id}.mp3`);
    const done = () => resolve();
    clip.onended = done;
    clip.onerror = done;
    window.setTimeout(done, 8000);
    clip.play().catch(done);
  });
