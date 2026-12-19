import { defineCopy } from "./define";
import { count, localeOf, type PluralForms } from "./format";

const en = {
  books: { one: "{n} book", other: "{n} books" },
  pages: { one: "{n} page", other: "{n} pages" },
  days: { one: "{n} day", other: "{n} days" },
} satisfies Record<string, PluralForms>;

const ar = {
  books: { zero: "لا كتب", one: "كتاب واحد", two: "كتابان", few: "{n} كتب", many: "{n} كتابًا", other: "{n} كتاب" },
  pages: { zero: "لا صفحات", one: "صفحة واحدة", two: "صفحتان", few: "{n} صفحات", many: "{n} صفحة", other: "{n} صفحة" },
  days: { zero: "{n} يوم", one: "يوم واحد", two: "يومان", few: "{n} أيام", many: "{n} يومًا", other: "{n} يوم" },
  hours: { zero: "لا ساعات", one: "ساعة واحدة", two: "ساعتان", few: "{n} ساعات", many: "{n} ساعة", other: "{n} ساعة" },
  minutes: { zero: "لا دقائق", one: "دقيقة واحدة", two: "دقيقتان", few: "{n} دقائق", many: "{n} دقيقة", other: "{n} دقيقة" },
  agoDays: { two: "منذ يومين", few: "منذ {n} أيام", many: "منذ {n} يومًا", other: "منذ {n} يوم" },
} satisfies Record<string, PluralForms>;

export const COMMON = defineCopy({
  cancel: "Cancel", close: "Close", delete: "Delete", remove: "Remove",
  error: "Error", success: "Success",
  books: (n: number) => count(n, "en", en.books),
  pages: (n: number) => count(n, "en", en.pages),
  days: (n: number) => count(n, "en", en.days),
  /** "0 min", "12 min", "1 h 05 min". */
  duration: (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} min`;
    return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;
  },
  /** Whole minutes rounded up: "18 min", "1 h", "1 h 5 min". */
  allowance: (seconds: number) => {
    const minutes = Math.ceil(seconds / 60);
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h === 0) return `${m} min`;
    return m === 0 ? `${h} h` : `${h} h ${m} min`;
  },
  today: "Today", yesterday: "Yesterday",
  daysAgo: (n: number) => `${n} days ago`,
  dateLocale: localeOf("en") as string | undefined,
  connected: "Connected", connectedBody: "Successfully connected to the backend server.",
  connectionError: "Connection Error",
  connectionBody: "Cannot connect to the backend server. Some features may not work properly.",
  connectionSteps: [
    "Make sure the backend server is running",
    "Check if it's running on the correct port (3001)",
    "Restart the application if problems persist",
  ],
  sessionEnded: "Your session ended", sessionEndedBody: "Sign in again to continue.",
  bookAdded: "Book added to library", pdfUploaded: "PDF uploaded successfully",
  bookDeleted: "Book deleted.", bookRemoved: "Book removed from your library.", bookUpdated: "Book updated successfully",
  loadFailed: "Failed to load library", addFailed: "Failed to add book", createFailed: "Failed to create book",
  uploadFailed: "Failed to upload PDF", removeFailed: "Failed to remove book", updateFailed: "Failed to update book",
  exporting: "Exporting…", exportFailed: "Export failed", exportFailedBody: "Couldn't download your reading time. Try again.",
})({
  cancel: "إلغاء", close: "إغلاق", delete: "حذف", remove: "إزالة",
  error: "خطأ", success: "تم بنجاح",
  books: (n: number) => count(n, "ar", ar.books),
  pages: (n: number) => count(n, "ar", ar.pages),
  days: (n: number) => count(n, "ar", ar.days),
  duration: (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h === 0) return count(m, "ar", ar.minutes);
    const hours = count(h, "ar", ar.hours);
    return m === 0 ? hours : `${hours} و${count(m, "ar", ar.minutes)}`;
  },
  allowance: (seconds: number) => {
    const minutes = Math.ceil(seconds / 60);
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h === 0) return count(m, "ar", ar.minutes);
    const hours = count(h, "ar", ar.hours);
    return m === 0 ? hours : `${hours} و${count(m, "ar", ar.minutes)}`;
  },
  today: "اليوم", yesterday: "أمس",
  daysAgo: (n: number) => count(n, "ar", ar.agoDays),
  dateLocale: localeOf("ar"),
  connected: "متصل", connectedBody: "تم الاتصال بالخادم بنجاح.",
  connectionError: "تعذّر الاتصال",
  connectionBody: "تعذّر الاتصال بالخادم، وقد لا تعمل بعض الميزات كما ينبغي.",
  connectionSteps: [
    "تأكد من تشغيل الخادم",
    "تحقق من أنه يعمل على المنفذ الصحيح (٣٠٠١)",
    "أعد تشغيل التطبيق إن استمرت المشكلة",
  ],
  sessionEnded: "انتهت جلستك", sessionEndedBody: "سجّل الدخول مجددًا للمتابعة.",
  bookAdded: "أُضيف الكتاب إلى المكتبة", pdfUploaded: "رُفع الملف بنجاح",
  bookDeleted: "حُذف الكتاب.", bookRemoved: "أُزيل الكتاب من مكتبتك.", bookUpdated: "حُدّثت بيانات الكتاب.",
  loadFailed: "تعذّر تحميل المكتبة", addFailed: "تعذّرت إضافة الكتاب", createFailed: "تعذّر إنشاء الكتاب",
  uploadFailed: "تعذّر رفع الملف", removeFailed: "تعذّرت إزالة الكتاب", updateFailed: "تعذّر تحديث بيانات الكتاب",
  exporting: "جارٍ التصدير…", exportFailed: "تعذّر التصدير", exportFailedBody: "تعذّر تنزيل وقت قراءتك. أعد المحاولة.",
});
