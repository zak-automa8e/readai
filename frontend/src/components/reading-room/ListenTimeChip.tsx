import { Headphones } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import { usePlan } from "@/hooks/usePlan";
import { localeOf, useT } from "@/i18n";

/**
 * "18 min": the minutes of new audio left today on the plan. Only audio voiced at the listener's
 * request counts; already-voiced clips, Read mode and replays never do. Turns red at zero.
 */
export const ListenTimeChip = ({ limitReached = false }: { limitReached?: boolean }) => {
  const { data: plan } = usePlan();
  const { reader: { room: { daily: t } }, common, lang, dir } = useT();
  if (!plan) return null;

  const atLimit = limitReached || plan.remainingSeconds <= 0;
  const left = common.allowance(plan.remainingSeconds);
  const resets = new Date(plan.resetsAt).toLocaleTimeString(localeOf(lang) ?? [], { hour: "2-digit", minute: "2-digit" });
  const sentence = (atLimit ? t.limitReached : t.left).replace("{time}", atLimit ? resets : left);
  const [before, after] = (atLimit ? t.limitReached : t.left).split("{time}");

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          role="status"
          tabIndex={0}
          className={
            "flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm border px-2 text-xs tabular-nums focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring " +
            (atLimit ? "border-destructive/40 text-destructive" : "border-border text-muted-foreground")
          }
          aria-label={sentence}
        >
          <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
          {atLimit ? <span>{t.limitShort}</span> : <bdi>{left}</bdi>}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-64" dir={dir}>
        <p>{before}<bdi>{atLimit ? resets : left}</bdi>{after}</p>
        <p className="mt-1">{t.freeRule}</p>
      </TooltipContent>
    </Tooltip>
  );
};
