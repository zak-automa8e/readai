import { Check, Headphones } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlan } from "@/hooks/usePlan";
import { PagesAheadSetting } from "@/components/settings/PagesAheadSetting";
import { localeOf, useT } from "@/i18n";
import type { PlanSummary } from "@/types/segments";

const panel = "rounded-lg border border-border bg-card p-[18px]";

/**
 * The listener's plan and today's listening (audio pipeline story 8). Read only: plans are
 * assigned by hand until payments (story 12) add upgrade and cancel.
 */
export const PlanSection = () => {
  const { data: plan, isLoading, isError } = usePlan();
  const { lang, common, settings: { plan: t } } = useT();

  const formatPrice = ({ priceCents, currency }: PlanSummary) =>
    priceCents === 0
      ? t.free
      : t.perMonth(new Intl.NumberFormat(localeOf(lang), { style: "currency", currency: currency.toUpperCase(), minimumFractionDigits: 0 }).format(priceCents / 100));
  const resetTime = (resetsAt: string) =>
    new Date(resetsAt).toLocaleTimeString(localeOf(lang) ?? [], { hour: "2-digit", minute: "2-digit" });

  const [planBefore, planRest] = t.planLine.split("{plan}");
  const [planMid, planAfter] = planRest.split("{minutes}");
  const [leftBefore, leftAfter] = t.left.split("{time}");

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2">
        <Headphones className="h-5 w-5 text-primary" aria-hidden="true" />
        <h2 className="font-serif text-xl font-semibold">{t.title}</h2>
      </div>

      <div className={`${panel} space-y-6`}>
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-2 w-full" />
          </div>
        ) : isError || !plan ? (
          <p className="text-[12.5px] text-muted-foreground">{t.loadFailed}</p>
        ) : (
          <>
            <div className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm text-foreground">
                  {planBefore}<span className="font-semibold">{t.shortName(plan.plan, plan.name)}</span>{planMid}<bdi>{common.allowance(plan.limitSeconds)}</bdi>{planAfter}
                </p>
                <p className={`text-sm tabular-nums ${plan.remainingSeconds <= 0 ? "text-destructive" : "text-muted-foreground"}`}>
                  {leftBefore}<bdi>{common.allowance(plan.remainingSeconds)}</bdi>{leftAfter}
                </p>
              </div>
              <Progress
                value={plan.limitSeconds > 0 ? Math.min((plan.usedSeconds / plan.limitSeconds) * 100, 100) : 100}
                className="h-2"
                aria-label={t.left.replace("{time}", common.allowance(plan.remainingSeconds))}
              />
              <p className="text-[12.5px] text-muted-foreground">
                {t.freeRule} {t.renews}{" "}
                <bdi>{resetTime(plan.resetsAt)}</bdi>.
              </p>
            </div>

            <div className="divide-y divide-border rounded-md border border-border">
              {plan.plans.map((option) => {
                const current = option.id === plan.plan;
                return (
                  <div key={option.id} className={`flex items-center justify-between gap-4 px-4 py-3 max-md:flex-col max-md:items-stretch max-md:gap-1 ${current ? "bg-muted/50" : ""}`}>
                    <div className="flex items-center gap-2 max-md:flex-wrap">
                      <span className="text-sm font-medium text-foreground">{t.name(option.id, option.name)}</span>
                      {current && (
                        <span className="flex items-center gap-1 text-xs text-primary">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          {t.current}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-6 text-sm tabular-nums text-muted-foreground max-md:flex-wrap max-md:justify-between max-md:gap-x-3 max-md:gap-y-1">
                      <span><bdi>{t.perDay(common.allowance(option.dailyMinutes * 60))}</bdi></span>
                      <span className="w-24 text-end max-md:ms-auto max-md:w-auto"><bdi>{formatPrice(option)}</bdi></span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        <div className="border-t border-border pt-6">
          <PagesAheadSetting />
        </div>
      </div>
    </section>
  );
};
