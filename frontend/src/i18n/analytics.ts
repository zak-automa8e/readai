import { defineCopy } from "./define";
import { count, num, type PluralForms } from "./format";

const sessionsAr = { zero: "لا جلسات", one: "جلسة واحدة", two: "جلستان", few: "{n} جلسات", many: "{n} جلسة", other: "{n} جلسة" } satisfies PluralForms;
const daysAr = { zero: "{n} يوم", one: "يوم واحد", two: "يومان", few: "{n} أيام", many: "{n} يومًا", other: "{n} يوم" } satisfies PluralForms;
const lastDaysAr = { few: "آخر {n} أيام", many: "آخر {n} يومًا", other: "آخر {n} يوم" } satisfies PluralForms;
const overDaysAr = { few: "على مدى {n} أيام", many: "على مدى {n} يومًا", other: "على مدى {n} يوم" } satisfies PluralForms;

export const ANALYTICS = defineCopy({
  title: "Analytics", description: "Your recorded reading and listening time",
  lastDays: (days: number) => `Last ${days} days`,
  export: "Export data (CSV)",
  loadFailed: "Couldn't load your reading time.", tryAgain: "Try again", loading: "Loading…",
  emptyTitle: "No reading recorded yet", emptyBody: "Time counts from today whenever you read or listen. Open a book and come back here.",
  split: (read: string, listen: string) => `Reading ${read} · listening ${listen}`,
  dailyAverage: "Daily average", overDays: (days: number) => `Over ${days} days`,
  averageSession: "Average session",
  sessionsInAll: (sessions: number) => `${sessions} session${sessions === 1 ? "" : "s"} in all`,
  streak: "Streak", streakDays: (days: number) => `${days} day${days === 1 ? "" : "s"}`,
  longest: (days: number) => `Longest ${days} · a day counts after 1 min`,
  timePerDay: "Time per day", byBook: "By book", allTime: "all time",
  book: "Book", progress: "Progress", time: "Time", sessions: "Sessions", lastRead: "Last read",
  removed: "Removed from your library", page: (page: number) => `Page ${page}`, percent: (value: number) => `${value}%`,
  sessionCount: (sessions: number) => String(sessions),
  chart: {
    reading: "Reading", listening: "Listening", showChart: "Show chart", showTable: "Show as table",
    day: "Day", total: "Total",
    readout: (date: string, total: string, read: string, listen: string) => `${date} · ${total} (reading ${read}, listening ${listen})`,
  },
})({
  title: "الإحصاءات", description: "وقت قراءتك واستماعك المسجَّل",
  lastDays: (days: number) => count(days, "ar", lastDaysAr),
  export: "تصدير البيانات (CSV)",
  loadFailed: "تعذّر تحميل وقت قراءتك.", tryAgain: "أعد المحاولة", loading: "جارٍ التحميل…",
  emptyTitle: "لم تُسجَّل أي قراءة بعد", emptyBody: "يُحتسب الوقت من اليوم كلما قرأت أو استمعت. افتح كتابًا ثم عُد إلى هنا.",
  split: (read: string, listen: string) => `القراءة ${read}، والاستماع ${listen}`,
  dailyAverage: "المعدل اليومي", overDays: (days: number) => count(days, "ar", overDaysAr),
  averageSession: "متوسط الجلسة",
  sessionsInAll: (sessions: number) => `${count(sessions, "ar", sessionsAr)} في المجموع`,
  streak: "سلسلة القراءة", streakDays: (days: number) => count(days, "ar", daysAr),
  longest: (days: number) => `الأطول: ${num(days, "ar")} · يُحتسب اليوم بعد دقيقة واحدة`,
  timePerDay: "الوقت في كل يوم", byBook: "حسب الكتاب", allTime: "منذ البداية",
  book: "الكتاب", progress: "التقدّم", time: "الوقت", sessions: "الجلسات", lastRead: "آخر قراءة",
  removed: "أُزيل من مكتبتك", page: (page: number) => `الصفحة ${num(page, "ar")}`, percent: (value: number) => `${num(value, "ar")}٪`,
  sessionCount: (sessions: number) => num(sessions, "ar"),
  chart: {
    reading: "القراءة", listening: "الاستماع", showChart: "عرض الرسم البياني", showTable: "عرض كجدول",
    day: "اليوم", total: "المجموع",
    readout: (date: string, total: string, read: string, listen: string) => `${date} · ${total} (القراءة ${read}، الاستماع ${listen})`,
  },
});
