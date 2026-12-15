import { Check, Headphones } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlan } from "@/hooks/usePlan";
import { PagesAheadSetting } from "@/components/settings/PagesAheadSetting";
import { localeOf, useT } from "@/i18n";
import type { PlanSummary } from "@/types/segments";

/**
 * The listener's plan and today's listening (audio pipeline story 8). Read only: plans are
 * assigned by hand until payments (story 12) add upgrade and cancel.
 */
export const PlanSection = () => {
  const { data: plan, isLoading, isError } = usePlan();
  const { lang, settings: { plan: t } } = useT();

  const formatPrice = ({ priceCents, currency }: PlanSummary) =>
    priceCents === 0
      ? t.free
      : t.perMonth(new Intl.NumberFormat(localeOf(lang), { style: "currency", currency: currency.toUpperCase(), minimumFractionDigits: 0 }).format(priceCents / 100));
  const resetTime = (resetsAt: string) =>
    new Date(resetsAt).toLocaleTimeString(localeOf(lang) ?? [], { hour: "2-digit", minute: "2-digit" });

  return (
    <section>
      <div className="mb-6 flex items-center gap-2">
        <Headphones className="h-5 w-5 text-primary" />
        <h2 className="text-xl font-semibold text-foreground">{t.title}</h2>
      </div>

      <Card className="space-y-6 p-6 shadow-none">
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-2 w-full" />
          </div>
        ) : isError || !plan ? (
          <p className="text-sm text-muted-foreground">{t.loadFailed}</p>
        ) : (
          <>
            <div className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm text-foreground">
                  <span className="font-semibold">{t.name(plan.plan, plan.name)}</span>{t.limit(plan.limit)}
                </p>
                <p className={`text-sm tabular-nums ${plan.remainingToday === 0 ? "text-destructive" : "text-muted-foreground"}`}>
                  <bdi>{t.usage(plan.usedToday, plan.limit)}</bdi>{" "}
                  {t.usedToday}
                </p>
              </div>
              <Progress
                value={plan.limit > 0 ? Math.min((plan.usedToday / plan.limit) * 100, 100) : 100}
                className="h-2"
                aria-label={t.usageLabel(plan.usedToday, plan.limit)}
              />
              <p className="text-sm text-muted-foreground">
                {t.countNote[0]}{" "}
                <bdi>{resetTime(plan.resetsAt)}</bdi>{t.countNote[1]}
              </p>
            </div>

            <div className="divide-y divide-border rounded-md border border-border">
              {plan.plans.map((option) => {
                const current = option.id === plan.plan;
                return (
                  <div key={option.id} className={`flex items-center justify-between gap-4 px-4 py-3 ${current ? "bg-muted/50" : ""}`}>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-foreground">{t.name(option.id, option.name)}</span>
                      {current && (
                        <span className="flex items-center gap-1 text-xs text-primary">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          {t.current}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-6 text-sm tabular-nums text-muted-foreground">
                      <span>{t.perDay(option.dailyPageLimit)}</span>
                      <span className="w-24 text-end"><bdi>{formatPrice(option)}</bdi></span>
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
      </Card>
    </section>
  );
};
