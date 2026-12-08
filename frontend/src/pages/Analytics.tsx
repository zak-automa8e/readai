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

const RANGES = { "7": "Last 7 days", "30": "Last 30 days", "90": "Last 90 days" } as const;

/** Reading analytics from recorded sessions (reading_time_sessions); nothing here is estimated. */
const Analytics = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { books } = useBooks();
  const [range, setRange] = useState<keyof typeof RANGES>("30");
  const [exporting, setExporting] = useState(false);
  const stats = useReadingStats(Number(range));
  const data = stats.data;

  const exportCsv = async () => {
    setExporting(true);
    try {
      await readingService.downloadCsv();
    } catch {
      toast({ title: "Export failed", description: "Couldn't download your reading time. Try again.", variant: "destructive" });
    } finally {
      setExporting(false);
    }
  };

  const inRange = data ? data.days.reduce((acc, d) => ({ seconds: acc.seconds + d.seconds, read: acc.read + d.readSeconds, listen: acc.listen + d.listenSeconds }), { seconds: 0, read: 0, listen: 0 }) : null;
  const hasTime = Boolean(data && data.totals.seconds > 0);
  const titleOf = (id: string) => books.find((b) => b.id === id);

  return (
    <ContentLayout title="Analytics" description="Your recorded reading and listening time">
      <div className="mx-auto max-w-5xl space-y-8">
        <div className="flex flex-wrap items-center gap-3">
          <Select value={range} onValueChange={(v) => setRange(v as keyof typeof RANGES)}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(RANGES).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" className="ms-auto gap-2" onClick={exportCsv} disabled={!hasTime || exporting}>
            <Download className="h-4 w-4" /> {exporting ? "Exporting…" : "Export data (CSV)"}
          </Button>
        </div>

        {stats.isError ? (
          <p className="text-muted-foreground">Couldn't load your reading time. <button className="text-primary hover:underline" onClick={() => stats.refetch()}>Try again</button></p>
        ) : !data || !inRange ? (
          <p className="text-muted-foreground">Loading…</p>
        ) : !hasTime ? (
          <div className="rounded-md border border-dashed border-border p-10 text-center">
            <h2 className="font-serif text-lg font-semibold">No reading recorded yet</h2>
            <p className="mt-1 text-muted-foreground">Time counts from today whenever you read or listen. Open a book and come back here.</p>
          </div>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border lg:grid-cols-4">
              {[
                [RANGES[range], formatDuration(inRange.seconds), `Reading ${formatDuration(inRange.read)} · listening ${formatDuration(inRange.listen)}`],
                ["Daily average", formatDuration(Math.round(inRange.seconds / data.days.length)), `Over ${data.days.length} days`],
                ["Average session", formatDuration(data.totals.averageSessionSeconds), `${data.totals.sessions} session${data.totals.sessions === 1 ? "" : "s"} in all`],
                ["Streak", `${data.streak.current} day${data.streak.current === 1 ? "" : "s"}`, `Longest ${data.streak.longest} · a day counts after 1 min`],
              ].map(([label, value, note]) => (
                <div key={label} className="bg-background p-4">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="mt-1 font-serif text-xl font-semibold">{value}</dd>
                  <dd className="mt-1 text-xs text-muted-foreground">{note}</dd>
                </div>
              ))}
            </dl>

            <section className="space-y-3">
              <h2 className="font-serif text-lg font-semibold">Time per day</h2>
              <DailyTimeChart days={data.days} />
            </section>

            <section className="space-y-3">
              <h2 className="font-serif text-lg font-semibold">By book <span className="font-sans text-sm font-normal text-muted-foreground">all time</span></h2>
              <div className="overflow-x-auto rounded-md border border-border">
                <table className="w-full text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr><th className="p-3 text-start font-medium">Book</th><th className="p-3 text-start font-medium">Progress</th><th className="p-3 text-end font-medium">Time</th><th className="p-3 text-end font-medium">Sessions</th><th className="p-3 text-start font-medium">Last read</th></tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {data.books.map((row) => {
                      const book = titleOf(row.bookId);
                      const p = book ? bookProgress(book) : null;
                      return (
                        <tr key={row.bookId} className={`border-t border-border ${book && !book.unavailable ? "cursor-pointer hover:bg-muted" : ""}`} onClick={() => book && !book.unavailable && navigate(readPath(book.id))}>
                          <td className="max-w-xs p-3"><span dir="auto" className="block truncate font-serif">{book ? book.title : "Removed from your library"}</span></td>
                          <td className="w-48 p-3">
                            {p && p.percent !== null ? <div className="flex items-center gap-2"><Progress value={p.percent} className="h-1 flex-1" /><span className="text-xs text-muted-foreground">{p.percent}%</span></div> : <span className="text-xs text-muted-foreground">{p ? `Page ${p.page}` : "—"}</span>}
                          </td>
                          <td className="p-3 text-end">{formatDuration(row.seconds)}</td>
                          <td className="p-3 text-end">{row.sessions}</td>
                          <td className="p-3 text-muted-foreground">{formatAgo(row.lastReadAt)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </ContentLayout>
  );
};

export default Analytics;
