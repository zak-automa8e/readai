import { Volume2 } from "lucide-react";
import { cn } from "@/lib/utils";

/** Which word of a line the voice is on, from how far through the clip it is (words weighted by length). */
export const wordAt = (words: string[], progress: number) => {
  const total = words.reduce((sum, w) => sum + w.length + 1, 0);
  let seen = 0;
  for (let i = 0; i < words.length; i++) {
    seen += words[i].length + 1;
    if (progress * total < seen) return i;
  }
  return words.length;
};

interface LineProps {
  text: string;
  lang: string;
  /** The line is said: grey. */
  past?: boolean;
  /** 0 to 1 through the clip while it plays; ignored for past lines. */
  progress?: number;
  playing?: boolean;
  replayLabel?: string;
  onReplay?: () => void;
}

/** One guide line. Words already said are in full ink, the one being said is marked in red ink. */
export const LetterLine = ({ text, lang, past, progress = 1, playing, replayLabel, onReplay }: LineProps) => {
  const words = text.split(/\s+/);
  const now = past ? -1 : wordAt(words, progress);
  return (
    <div className="flex items-start gap-3">
      {onReplay && (
        <button
          type="button"
          onClick={onReplay}
          aria-label={replayLabel}
          className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-card text-primary hover:bg-muted"
        >
          {playing ? <span className="ob-bars" aria-hidden="true"><i /><i /><i /></span> : <Volume2 className="h-4 w-4" />}
        </button>
      )}
      <p lang={lang} className={cn("font-serif text-[22px] leading-[1.5] rtl:text-[26px] rtl:leading-[1.8]", past && "text-muted-foreground")}>
        {words.map((word, i) => (
          <span key={i}>
            <span
              className={cn(
                "rounded-[2px] transition-colors duration-150",
                !past && i > now && "text-muted-foreground/55",
                !past && i === now && playing && "bg-highlight shadow-[inset_0_-2px_rgb(var(--red-ink))]",
              )}
            >
              {word}
            </span>{" "}
          </span>
        ))}
      </p>
    </div>
  );
};

/** The left half: the guide's lines written on a sheet, one more with each step. Also the page that turns. */
export const LetterPage = ({ eyebrow, className, children }: { eyebrow: string; className?: string; children: React.ReactNode }) => (
  <section className={cn("min-w-0 items-center justify-center border-e border-border bg-muted p-12", className)}>
    <div className="flex min-h-[360px] w-full max-w-[460px] flex-col gap-[18px] rounded-md border border-border bg-card px-10 py-11">
      <small className="text-xs uppercase tracking-[0.06em] text-muted-foreground rtl:tracking-normal">{eyebrow}</small>
      {children}
    </div>
  </section>
);
