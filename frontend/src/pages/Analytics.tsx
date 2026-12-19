import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Download } from "lucide-react";
import { ContentLayout } from "@/components/layouts/ContentLayout";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useBooks } from "@/contexts/BooksContext";
import { readPath } from "@/components/reading-room/hooks/useBookFromUrl";
import { useReadingStats } from "@/hooks/useReadingStats";
import { readingService } from "@/services/readingService";
import { DailyTimeChart } from "@/components/analytics/DailyTimeChart";
import { bookProgress, formatAgo, formatDuration } from "@/lib/readingProgress";
import { useT } from "@/i18n";

const RANGES = ["7", "30", "90"] as const;
const panel = "rounded-lg border border-border bg-card p-[18px]";

/** Reading analytics from recorded sessions (reading_time_sessions); nothing here is estimated. */
const Analytics = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { books } = useBooks();
  const { lang, dir, common, analytics: t } = useT();
  const [range, setRange] = useState<(typeof RANGES)[number]>("30");
  const [exporting, setExporting] = useState(false);
  const stats = useReadingStats(Number(range));
  const data = stats.data;
  const dur = (seconds: number) => formatDuration(seconds, lang);

  const exportCsv = async () => {
    setExporting(true);
    try {
      await readingService.downloadCsv();
    } catch {
      toast({ title: common.exportFailed, description: common.exportFailedBody, variant: "destructive" });
    } finally {
      setExporting(false);
    }
  };

  const inRange = data ? data.days.reduce((acc, d) => ({ seconds: acc.seconds + d.seconds, read: acc.read + d.readSeconds, listen: acc.listen + d.listenSeconds }), { seconds: 0, read: 0, listen: 0 }) : null;
  const hasTime = Boolean(data && data.totals.seconds > 0);
  const titleOf = (id: string) => books.find((b) => b.id === id);

  const toolbar = (
    <>
      <Select dir={dir} value={range} onValueChange={(v) => setRange(v as (typeof RANGES)[number])}>
        <SelectTrigger className="h-9 w-40"><SelectValue /></SelectTrigger>
        <SelectContent>
          {RANGES.map((value) => <SelectItem key={value} value={value}>{t.lastDays(Number(value))}</SelectItem>)}
        </SelectContent>
      </Select>
      <Button variant="outline" className="gap-1.5 font-normal" onClick={exportCsv} disabled={!hasTime || exporting}>
        <Download className="h-4 w-4" /> {exporting ? common.exporting : t.export}
      </Button>
    </>
  );

  return (
    <ContentLayout title={t.title} description={t.description} actions={toolbar}>
      {stats.isError ? (
        <div role="alert" className="flex flex-col items-center gap-2.5 rounded-lg border border-dashed border-border px-4 py-12 text-center text-muted-foreground">
          <p className="text-foreground">{t.loadFailed}</p>
          <Button variant="outline" onClick={() => stats.refetch()}>{t.tryAgain}</Button>
        </div>
      ) : !data || !inRange ? (
        <p className="text-muted-foreground">{t.loading}</p>
      ) : !hasTime ? (
        <div className="flex flex-col items-center gap-2.5 rounded-lg border border-dashed border-border px-4 py-12 text-center text-muted-foreground">
          <h2 className="font-serif text-lg font-semibold text-foreground">{t.emptyTitle}</h2>
          <p>{t.emptyBody}</p>
        </div>
      ) : (
        <div className="space-y-8">
          <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              [t.lastDays(Number(range)), dur(inRange.seconds), t.split(dur(inRange.read), dur(inRange.listen))],
              [t.dailyAverage, dur(Math.round(inRange.seconds / data.days.length)), t.overDays(data.days.length)],
              [t.averageSession, dur(data.totals.averageSessionSeconds), t.sessionsInAll(data.totals.sessions)],
              [t.streak, t.streakDays(data.streak.current), t.longest(data.streak.longest)],
            ].map(([label, value, note]) => (
              <div key={label} className={panel}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-1 font-serif text-2xl font-semibold"><bdi>{value}</bdi></dd>
                <dd className="mt-1 text-xs text-muted-foreground">{note}</dd>
              </div>
            ))}
          </dl>

          <section className="space-y-3">
            <h2 className="font-serif text-xl font-semibold">{t.timePerDay}</h2>
            <div className={panel}>
              <DailyTimeChart days={data.days} />
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="font-serif text-xl font-semibold">{t.byBook} <span className="font-sans text-sm font-normal text-muted-foreground">{t.allTime}</span></h2>
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr><th className="p-3 text-start font-medium">{t.book}</th><th className="p-3 text-start font-medium">{t.progress}</th><th className="p-3 text-end font-medium">{t.time}</th><th className="p-3 text-end font-medium">{t.sessions}</th><th className="p-3 text-start font-medium">{t.lastRead}</th></tr>
                </thead>
                <tbody className="tabular-nums">
                  {data.books.map((row) => {
                    const book = titleOf(row.bookId);
                    const p = book ? bookProgress(book) : null;
                    return (
                      <tr key={row.bookId} className={`border-t border-border ${book && !book.unavailable ? "cursor-pointer hover:bg-muted" : ""}`} onClick={() => book && !book.unavailable && navigate(readPath(book.id))}>
                        <td className="max-w-xs p-3">{book ? <span dir="auto" className="block truncate font-serif">{book.title}</span> : <span className="block truncate font-serif">{t.removed}</span>}</td>
                        <td className="w-48 p-3">
                          {p && p.percent !== null ? <div className="flex items-center gap-2"><Progress value={p.percent} className="h-1 flex-1" /><span className="text-xs text-muted-foreground"><bdi>{t.percent(p.percent)}</bdi></span></div> : <span className="text-xs text-muted-foreground">{p ? <bdi>{t.page(p.page)}</bdi> : "—"}</span>}
                        </td>
                        <td className="p-3 text-end"><bdi>{dur(row.seconds)}</bdi></td>
                        <td className="p-3 text-end"><bdi>{t.sessionCount(row.sessions)}</bdi></td>
                        <td className="p-3 text-muted-foreground"><bdi>{formatAgo(row.lastReadAt, lang)}</bdi></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </ContentLayout>
  );
};

export default Analytics;
