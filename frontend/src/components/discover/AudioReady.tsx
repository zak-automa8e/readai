import { Headphones } from "lucide-react";
import type { PublicBook } from "@/services/discoverService";
import { num, useT, voiceLabel } from "@/i18n";

/** Which pages of a shared book are already voiced, how long they run and in whose voice. */
export const AudioReady = ({ book, maxRanges }: { book: PublicBook; maxRanges?: number }) => {
  const { lang, voiceNames, discover: t } = useT();
  if (!book.audio) return null;

  const { ranges, seconds } = book.audio;
  const shown = ranges.slice(0, maxRanges);
  const list = shown
    .map(([first, last]) => (first === last ? num(first, lang) : `${num(first, lang)}-${num(last, lang)}`))
    .join(t.listSeparator);
  const single = ranges.length === 1 && ranges[0][0] === ranges[0][1];

  return (
    <p className="flex items-start gap-1 text-xs text-muted-foreground">
      <Headphones className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0">
        {t.audioReady(shown.length < ranges.length ? t.andMore(list) : list, single, Math.max(1, Math.round(seconds / 60)))}
        {book.narratorName && <span className="block">{t.voice} <bdi>{voiceLabel(voiceNames, book.narratorName)}</bdi></span>}
      </span>
    </p>
  );
};
