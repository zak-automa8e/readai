import { useState } from "react";
import type { ReadingDay } from "@/services/readingService";
import { formatDuration } from "@/lib/readingProgress";

// Validated pair (dataviz validator, light on #F7F5EF and dark on #0D1124): lapis = listening, gold = reading.
const LISTEN = "bg-[#3556B8] dark:bg-[#7089DE]";
const READ = "bg-[#9C7322] dark:bg-[#BE9238]";

const dayLabel = (date: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T12:00:00`).toLocaleDateString([], opts);

/** Minutes per day, reading and listening stacked, with a hover readout and a table view. */
export const DailyTimeChart = ({ days }: { days: ReadingDay[] }) => {
  const [hover, setHover] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const max = Math.max(60, ...days.map((d) => d.seconds));
  const every = days.length <= 7 ? 1 : days.length <= 31 ? 7 : 14; // x labels: daily for a week, else weekly/fortnightly
  const shown = hover !== null ? days[hover] : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-sm ${READ}`} /> Reading</span>
        <span className="flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-sm ${LISTEN}`} /> Listening</span>
        <span className="ms-auto min-h-4 text-foreground">
          {shown && `${dayLabel(shown.date, { weekday: "short", day: "numeric", month: "short" })} · ${formatDuration(shown.seconds)} (reading ${formatDuration(shown.readSeconds)}, listening ${formatDuration(shown.listenSeconds)})`}
        </span>
        <button className="text-primary hover:underline" onClick={() => setAsTable((v) => !v)}>{asTable ? "Show chart" : "Show as table"}</button>
      </div>

      {asTable ? (
        <div className="max-h-72 overflow-auto rounded-md border border-border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-background text-xs text-muted-foreground">
              <tr><th className="p-2 text-start font-medium">Day</th><th className="p-2 text-end font-medium">Reading</th><th className="p-2 text-end font-medium">Listening</th><th className="p-2 text-end font-medium">Total</th></tr>
            </thead>
            <tbody className="tabular-nums">
              {[...days].reverse().map((d) => (
                <tr key={d.date} className="border-t border-border">
                  <td className="p-2">{dayLabel(d.date, { weekday: "short", day: "numeric", month: "short" })}</td>
                  <td className="p-2 text-end">{formatDuration(d.readSeconds)}</td>
                  <td className="p-2 text-end">{formatDuration(d.listenSeconds)}</td>
                  <td className="p-2 text-end">{formatDuration(d.seconds)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div>
          <div className="relative flex h-48 items-end gap-[2px] border-b border-border" onMouseLeave={() => setHover(null)}>
            {days.map((d, i) => (
              <div
                key={d.date}
                className={`flex h-full flex-1 flex-col justify-end ${hover === i ? "bg-muted" : ""}`}
                onMouseEnter={() => setHover(i)}
                aria-label={`${d.date}: ${formatDuration(d.seconds)}`}
              >
                {d.listenSeconds > 0 && <div className={`rounded-t-[4px] ${LISTEN}`} style={{ height: `${(d.listenSeconds / max) * 100}%` }} />}
                {d.readSeconds > 0 && <div className={`${d.listenSeconds > 0 ? "mt-[2px]" : "rounded-t-[4px]"} ${READ}`} style={{ height: `${(d.readSeconds / max) * 100}%` }} />}
              </div>
            ))}
          </div>
          <div className="mt-1 flex gap-[2px] text-[11px] text-muted-foreground">
            {days.map((d, i) => (
              <span key={d.date} className="flex-1 overflow-visible whitespace-nowrap">
                {(days.length - 1 - i) % every === 0 ? dayLabel(d.date, every === 1 ? { weekday: "short" } : { day: "numeric", month: "short" }) : ""}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
