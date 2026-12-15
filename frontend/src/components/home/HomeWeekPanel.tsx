import { Link } from "react-router-dom";
import { useReadingStats } from "@/hooks/useReadingStats";
import type { ReadingStats } from "@/services/readingService";
import { formatDuration } from "@/lib/readingProgress";
import { useT } from "@/i18n";
import { cn } from "@/lib/utils";

const DAYS = 35;
const LEVEL_CLASS = ["bg-muted", "bg-primary/25", "bg-primary/45", "bg-primary/70", "bg-primary"];

const Calendar = ({ days }: { days: ReadingStats["days"] }) => {
  const { home: t, common, lang } = useT();
  const max = Math.max(...days.map((d) => d.seconds), 1);
  const level = (s: number) => (s <= 0 ? 0 : Math.ceil((s / max) * 4));
  const dayLabel = (date: string) =>
    new Date(`${date}T00:00:00`).toLocaleDateString(common.dateLocale ?? [], { weekday: "short", day: "numeric", month: "short" });
  return (
    <>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d, i) => (
          <i
            key={d.date}
            title={`${dayLabel(d.date)}: ${formatDuration(d.seconds, lang)}`}
            className={cn("block aspect-square rounded-[3px]", LEVEL_CLASS[level(d.seconds)], i === days.length - 1 && "outline outline-2 outline-offset-1 outline-foreground")}
          />
        ))}
      </div>
      <div className="flex items-center gap-1 text-[11px] text-muted-foreground" aria-hidden="true">
        <small>{t.less}</small>
        {LEVEL_CLASS.map((c) => <i key={c} className={cn("block aspect-square w-3 rounded-[3px]", c)} />)}
        <small>{t.more}</small>
      </div>
    </>
  );
};

const Header = ({ title }: { title: string }) => {
  const { home: t } = useT();
  return (
    <div className="flex items-baseline justify-between gap-2">
      <h2 className="font-serif text-base font-semibold">{title}</h2>
      <Link to="/analytics" className="text-sm text-primary hover:underline">{t.analytics}</Link>
    </div>
  );
};

/** The side panel on Home: today's time, a five-week calendar, and four totals. */
export const HomeWeekPanel = () => {
  const { home: t, common, lang } = useT();
  const stats = useReadingStats(DAYS);
  const time = stats.data;
  const shell = "flex flex-col gap-4 rounded-lg border border-border bg-card p-[18px]";

  if (stats.isError) {
    return (
      <aside className={shell}>
        <Header title={t.last5} />
        <p className="text-muted-foreground">{t.loadFailed} <button className="text-primary hover:underline" onClick={() => stats.refetch()}>{t.tryAgain}</button></p>
      </aside>
    );
  }
  if (!time) {
    return (
      <aside className={shell} aria-busy="true">
        <Header title={t.last5} />
        <div className="h-12 w-24 animate-pulse rounded-md bg-muted" />
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: DAYS }, (_, i) => <i key={i} className="block aspect-square animate-pulse rounded-[3px] bg-muted" />)}
        </div>
      </aside>
    );
  }
  if (time.totals.seconds <= 0) {
    return (
      <aside className={shell}>
        <Header title={t.last5} />
        <p className="text-muted-foreground">{t.noReading}</p>
      </aside>
    );
  }
  return (
    <aside className={shell}>
      <Header title={t.last5} />
      <div>
        <small className="block text-xs text-muted-foreground">{t.today}</small>
        <b className="font-serif text-3xl font-semibold"><bdi>{formatDuration(time.today.seconds, lang)}</bdi></b>
      </div>
      <Calendar days={time.days.slice(-DAYS)} />
      <dl className="grid grid-cols-2 gap-3 border-t border-border pt-3.5">
        {[
          [t.thisWeek, formatDuration(time.week.seconds, lang)],
          [t.streak, common.days(time.streak.current)],
          [t.longest, common.days(time.streak.longest)],
          [t.allTime, formatDuration(time.totals.seconds, lang)],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-medium"><bdi>{value}</bdi></dd>
          </div>
        ))}
      </dl>
    </aside>
  );
};
