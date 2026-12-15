import { Headphones } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import { usePlan } from "@/hooks/usePlan";
import { localeOf, num, useT } from "@/i18n";

/**
 * "3 / 10 pages today": the pages listened to today against the plan's daily limit. A page counts
 * once a day when its audio first plays; Read mode and replays never count. Turns red at the limit.
 */
export const DailyPagesChip = ({ limitReached = false }: { limitReached?: boolean }) => {
  const { data: plan } = usePlan();
  const { reader: { room: { daily: t } }, lang, dir } = useT();
  if (!plan) return null;

  const atLimit = limitReached || plan.remainingToday === 0;
  const resets = new Date(plan.resetsAt).toLocaleTimeString(localeOf(lang) ?? [], { hour: "2-digit", minute: "2-digit" });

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
          aria-label={
            atLimit
              ? t.limitLabel(plan.usedToday, plan.limit, resets)
              : t.usedLabel(plan.usedToday, plan.limit)
          }
        >
          <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
          {atLimit && <span>{t.limitShort}</span>}
          <bdi dir="ltr">
            <bdi>{num(plan.usedToday, lang)}</bdi> / <bdi>{num(plan.limit, lang)}</bdi>
          </bdi>
          {!atLimit && <span>{t.today}</span>}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-64" dir={dir}>
        {t.tip(plan.name, plan.limit)}<bdi dir="ltr">{resets}</bdi>.
      </TooltipContent>
    </Tooltip>
  );
};
