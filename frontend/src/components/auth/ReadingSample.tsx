import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import guide from "@/onboarding/guideLines.json";
import type { AuthCopy } from "./authCopy";

/** The passage, one recorded clip per clause (scripts/generate-guide-clips.js). */
const CLAUSES = guide.lines.filter((line) => line.id.startsWith("passage-"));

/**
 * Login's left half (design B): a page of a book. Play reads it aloud and the red-ink mark moves
 * clause by clause with the voice, the way the reader marks what it is reading.
 */
export const ReadingSample = ({ t }: { t: AuthCopy }) => {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [at, setAt] = useState<number | null>(null); // clause being read; null = stopped

  useEffect(() => () => audio.current?.pause(), []);

  const playFrom = (index: number) => {
    if (index >= CLAUSES.length) return setAt(null);
    const clip = new Audio(`/guide/${CLAUSES[index].id}.mp3`);
    clip.onended = () => playFrom(index + 1);
    clip.onerror = () => setAt(null);
    audio.current = clip;
    setAt(index);
    clip.play().catch(() => setAt(null));
  };

  const toggle = () => {
    if (at !== null) {
      audio.current?.pause();
      setAt(null);
    } else {
      playFrom(0);
    }
  };

  return (
    <section className="hidden flex-col justify-between border-e border-border bg-card px-14 py-10 lg:flex">
      <BrandLogo className="h-7 self-start" />
      <p lang="ar" dir="rtl" className="max-w-[520px] text-justify font-book text-2xl leading-[2]">
        {CLAUSES.map((clause, i) => (
          <span key={clause.id}>
            <span className={at === i || (at === null && i === 1) ? "rounded-[3px] bg-highlight px-0.5 shadow-[inset_0_-2px_rgb(var(--red-ink))] transition-colors" : "transition-colors"}>
              {clause.text}
            </span>{" "}
          </span>
        ))}
      </p>
      <div className="flex items-center gap-3 text-[13px] text-muted-foreground">
        <button
          onClick={toggle}
          aria-label={at !== null ? t.pause : t.listen}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
        >
          {at !== null ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
        </button>
        <span>
          {t.caption}
          <br />
          <span className="font-serif">{t.source}</span>
        </span>
      </div>
    </section>
  );
};
