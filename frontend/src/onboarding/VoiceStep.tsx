import { Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { VOICES, type GuideLang, type WelcomeCopy } from "./welcomeCopy";
import { VOICE_NAMES } from "@/i18n/voiceNames";

interface VoiceStepProps {
  t: WelcomeCopy;
  lang: GuideLang;
  voice: string | null;
  /** The voice whose sample is playing. */
  hearing: string | null;
  onHear: (id: string) => void;
  onPick: (id: string) => void;
}

/** Voice rows: the round button plays that voice's sample without picking it, the row picks it. */
export const VoiceStep = ({ t, lang, voice, hearing, onHear, onPick }: VoiceStepProps) => (
  <div className="flex flex-col gap-2">
    {VOICES.map((v) => (
      <div
        key={v.id}
        className={cn(
          "flex items-center gap-3 rounded-lg border bg-card px-3 py-2",
          voice === v.id ? "border-primary ring-1 ring-primary" : "border-border",
        )}
      >
        <button
          type="button"
          onClick={() => onHear(v.id)}
          aria-label={`${t.hear}: ${v.id}`}
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border",
            hearing === v.id ? "border-transparent bg-primary text-primary-foreground" : "border-border bg-card text-primary hover:bg-muted",
          )}
        >
          {hearing === v.id ? <span className="ob-bars" aria-hidden="true"><i /><i /><i /><i /><i /></span> : <Play className="h-3.5 w-3.5 fill-current" />}
        </button>
        <button type="button" onClick={() => onPick(v.id)} aria-pressed={voice === v.id} className="flex min-w-0 flex-1 flex-col py-1 text-start">
          <b dir="auto" className="self-start font-medium">{VOICE_NAMES[lang][v.id] ?? v.id}</b>
          <small className="text-[12.5px] text-muted-foreground">{v[lang]}</small>
        </button>
        {voice === v.id && (
          <span className="whitespace-nowrap rounded-full bg-primary/10 px-2 py-0.5 text-[11.5px] text-primary">{t.isDefault}</span>
        )}
      </div>
    ))}
  </div>
);
