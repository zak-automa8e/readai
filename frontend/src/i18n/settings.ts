import { defineCopy } from "./define";
import { count, num, type PluralForms } from "./format";

const PLAN_NAMES: Record<string, string> = { free: "الخطة المجانية", basic: "الخطة الأساسية", pro: "الخطة الاحترافية" };
const pagesAr = { zero: "لا صفحات", one: "صفحة واحدة", two: "صفحتان", few: "{n} صفحات", many: "{n} صفحة", other: "{n} صفحة" } satisfies PluralForms;

export const SETTINGS = defineCopy({
  title: "Settings", description: "Changes save as you make them",
  listening: "Listening", appearance: "Appearance", yourData: "Your data",
  theme: "Theme", system: "System", light: "Light", dark: "Dark", interfaceLanguage: "Interface language",
  readingTime: "Reading time", readingTimeBody: "Every recorded reading and listening session, as a CSV file.", export: "Export data",
  plan: {
    title: "Plan and listening", loadFailed: "Your plan could not be loaded. Try again in a moment.",
    name: (_id: string, name: string) => name,
    /** Follows the plan name. */
    limit: (limit: number) => ` plan · ${limit} pages of listening a day`,
    usage: (used: number, limit: number) => `${used} / ${limit}`, usedToday: "used today",
    usageLabel: (used: number, limit: number) => `${used} of ${limit} pages used today`,
    countNote: ["A page counts once a day, the first time its audio plays. Listening to it again, reading, the text view and chat never count. Today's count starts over at", "."],
    current: "Current plan", perDay: (limit: number) => `${limit} pages a day`,
    free: "Free", perMonth: (price: string) => `${price} / month`,
  },
  ahead: {
    label: "Prepare ahead",
    body: "Text and audio are ready this many pages past where you are listening. More pages means fewer pauses when you skip ahead. Pages only count toward your daily limit when you listen to them.",
    saveFailed: "Your choice could not be saved. Try again in a moment.", loadFailed: "Could not be loaded.",
    option: (pages: number, isDefault: boolean) => `${pages === 1 ? "1 page" : `${pages} pages`}${isDefault ? " (default)" : ""}`,
  },
  voice: {
    label: "Default voice", loading: "Loading…", changeFailed: "Couldn't change the default voice",
    standard: "Narwi's standard voice", none: "Books use Narwi's standard voice.", create: "Create a voice in Voice Studio",
    hint: "You can still pick another voice for a book in the reader.", edit: "Edit voices",
  },
})({
  title: "الإعدادات", description: "تُحفظ التغييرات فور إجرائها",
  listening: "الاستماع", appearance: "المظهر", yourData: "بياناتك",
  theme: "السمة", system: "النظام", light: "فاتح", dark: "داكن", interfaceLanguage: "لغة الواجهة",
  readingTime: "وقت القراءة", readingTimeBody: "كل جلسات القراءة والاستماع المسجَّلة، في ملف CSV.", export: "تصدير البيانات",
  plan: {
    title: "الخطة والاستماع", loadFailed: "تعذّر تحميل خطتك. أعد المحاولة بعد قليل.",
    name: (id: string, name: string) => PLAN_NAMES[id] ?? `خطة ${name}`,
    limit: (limit: number) => ` · الاستماع إلى ${count(limit, "ar", { ...pagesAr, two: "صفحتين" })} يوميًا`,
    usage: (used: number, limit: number) => `${num(used, "ar")} من ${num(limit, "ar")}`, usedToday: "صفحة اليوم",
    usageLabel: (used: number, limit: number) => `استُخدمت ${num(used, "ar")} من ${num(limit, "ar")} صفحة اليوم`,
    countNote: ["تُحتسب الصفحة مرة واحدة في اليوم، عند أول تشغيل لصوتها. أما إعادة الاستماع إليها والقراءة وعرض النص والمحادثة فلا تُحتسب أبدًا. يبدأ عدّ اليوم من جديد عند", "."],
    current: "خطتك الحالية", perDay: (limit: number) => `${count(limit, "ar", pagesAr)} في اليوم`,
    free: "مجانًا", perMonth: (price: string) => `${price} شهريًا`,
  },
  ahead: {
    label: "التحضير المسبق",
    body: "يجهَّز النص والصوت لهذا العدد من الصفحات بعد الصفحة التي تستمع إليها. كلما زاد العدد قلّت فترات الانتظار عند التقدّم في الكتاب. ولا تُحتسب الصفحات من حدّك اليومي إلا عند الاستماع إليها.",
    saveFailed: "تعذّر حفظ اختيارك. أعد المحاولة بعد قليل.", loadFailed: "تعذّر التحميل.",
    option: (pages: number, isDefault: boolean) => `${count(pages, "ar", pagesAr)}${isDefault ? " (الافتراضي)" : ""}`,
  },
  voice: {
    label: "الصوت الافتراضي", loading: "جارٍ التحميل…", changeFailed: "تعذّر تغيير الصوت الافتراضي",
    standard: "الصوت القياسي", none: "تستخدم الكتب الصوت القياسي.", create: "أنشئ صوتًا في استوديو الأصوات",
    hint: "ما زال بإمكانك اختيار صوت آخر لأي كتاب من القارئ.", edit: "تعديل الأصوات",
  },
});
