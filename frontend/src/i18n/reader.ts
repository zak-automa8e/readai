import { defineCopy } from "./define";
import { num } from "./format";

const n = (value: number) => num(value, "ar");

/** The reading room's frame: header, rails, strips, mode switch, outline, notes list, daily chip, voice, volume. */
export const READER = defineCopy({
  back: "Library",
  lightTheme: "Light theme", darkTheme: "Dark theme",
  switchToLight: "Switch to light theme", switchToDark: "Switch to dark theme",
  railTabs: { pages: "Pages", outline: "Outline", notes: "Notes" },
  collapseRail: "Collapse rail", expandRail: "Expand rail", railLabel: "Reading rail",
  assistantLabel: "AI assistant", expandAssistant: "Expand assistant",
  strip: { chat: "Chat", notes: "Notes", explain: "Explain" },
  mode: {
    group: "Book mode", read: "Read", listen: "Listen",
    readHint: "Read: the PDF page, chat and notes", listenHint: "Listen: read aloud paragraph by paragraph",
    confirmTitle: "Listen to this book?",
    confirmBody: "The next pages are prepared as you listen; the first ones take a few seconds. Each page you listen to counts toward your daily pages.",
    switchedTitle: "Switched to Read", switchedBody: "The audio made so far is kept for when you listen again.",
    failedTitle: "Could not switch the mode", failedBody: "Try again in a moment.",
  },
  outline: {
    collapse: "Collapse section", expand: "Expand section", loading: "Loading outline...",
    none: "This book has no table of contents", label: "Table of contents",
  },
  notesRail: {
    loading: "Loading notes...", empty: "No notes yet.", label: "Notes by page",
    page: (page: number) => `Page ${page}`, noPage: "No page",
  },
  daily: {
    limitLabel: (used: number, limit: number, time: string) => `Daily limit reached: ${used} of ${limit} pages today. Starts over at ${time}.`,
    usedLabel: (used: number, limit: number) => `${used} of ${limit} pages listened to today`,
    limitShort: "Daily limit reached ·", today: "pages today",
    tip: (plan: string, limit: number) => `${plan} plan: ${limit} pages of listening a day. A page counts once a day, the first time its audio plays. Reading never counts. Starts over at `,
  },
  volume: "Volume", mute: "Mute", unmute: "Unmute",
  voice: {
    label: "Reading voice", placeholder: "Voice", tip: "Reading voice: who reads the book to you",
    base: "Base voice (", baseEnd: ")", isDefault: " (default)", create: "Create a voice…",
  },
})({
  back: "المكتبة",
  lightTheme: "المظهر الفاتح", darkTheme: "المظهر الداكن",
  switchToLight: "التبديل إلى المظهر الفاتح", switchToDark: "التبديل إلى المظهر الداكن",
  railTabs: { pages: "الصفحات", outline: "المحتويات", notes: "الملاحظات" },
  collapseRail: "طيّ الشريط", expandRail: "فتح الشريط", railLabel: "شريط القراءة",
  assistantLabel: "المساعد الذكي", expandAssistant: "فتح المساعد",
  strip: { chat: "المحادثة", notes: "الملاحظات", explain: "الشرح" },
  mode: {
    group: "وضع الكتاب", read: "قراءة", listen: "استماع",
    readHint: "القراءة: صفحة PDF والمحادثة والملاحظات", listenHint: "الاستماع: قراءة صوتية فقرةً فقرة",
    confirmTitle: "هل تريد الاستماع إلى هذا الكتاب؟",
    confirmBody: "تُجهَّز الصفحات التالية أثناء استماعك، وتستغرق الأولى بضع ثوانٍ. وتُحتسب كل صفحة تستمع إليها ضمن صفحاتك اليومية.",
    switchedTitle: "تم التبديل إلى وضع القراءة", switchedBody: "يبقى الصوت الذي أُنتج حتى الآن لحين عودتك إلى الاستماع.",
    failedTitle: "تعذّر تغيير الوضع", failedBody: "حاول مجددًا بعد قليل.",
  },
  outline: {
    collapse: "طيّ القسم", expand: "توسيع القسم", loading: "جارٍ تحميل المحتويات...",
    none: "ليس لهذا الكتاب فهرس محتويات", label: "فهرس المحتويات",
  },
  notesRail: {
    loading: "جارٍ تحميل الملاحظات...", empty: "لا توجد ملاحظات بعد.", label: "الملاحظات حسب الصفحة",
    page: (page: number) => `الصفحة ${n(page)}`, noPage: "بلا صفحة",
  },
  daily: {
    limitLabel: (used: number, limit: number, time: string) => `بلغت الحد اليومي: ${n(used)} من ${n(limit)} صفحة اليوم. يبدأ العدّ من جديد عند ${time}.`,
    usedLabel: (used: number, limit: number) => `استمعت إلى ${n(used)} من ${n(limit)} صفحة اليوم`,
    limitShort: "بلغت الحد اليومي ·", today: "صفحة اليوم",
    tip: (plan: string, limit: number) => `خطة ${plan}: ${n(limit)} صفحة استماع في اليوم. تُحتسب الصفحة مرة واحدة يوميًا، عند أول تشغيل لصوتها. أما القراءة فلا تُحتسب. يبدأ العدّ من جديد عند `,
  },
  volume: "مستوى الصوت", mute: "كتم الصوت", unmute: "إلغاء الكتم",
  voice: {
    label: "صوت القراءة", placeholder: "الصوت", tip: "صوت القراءة: من يقرأ لك الكتاب",
    base: "الصوت الأساسي (", baseEnd: ")", isDefault: " (الافتراضي)", create: "إنشاء صوت…",
  },
});
