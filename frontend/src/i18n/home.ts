import { defineCopy } from "./define";

export const HOME = defineCopy({
  title: "Home", addBook: "Add book",
  emptyTitle: "Your library is empty", emptyBody: "Add a PDF to start reading or listening.", addFirst: "Add your first book",
  nothing: "Nothing in progress yet. Open a book from your library to start.",
  continue: "Continue", upNext: "Up next",
  last5: "Last 5 weeks", analytics: "Analytics", less: "Less", more: "More",
  loadFailed: "Couldn't load your reading time.", tryAgain: "Try again",
  noReading: "No reading yet. Your time shows here from the first page.",
  today: "Today", thisWeek: "This week", streak: "Streak", longest: "Longest", allTime: "All time",
})({
  title: "الرئيسية", addBook: "إضافة كتاب",
  emptyTitle: "مكتبتك فارغة", emptyBody: "أضف ملف PDF لتبدأ القراءة أو الاستماع.", addFirst: "أضف أول كتاب",
  nothing: "لا شيء قيد القراءة بعد. افتح كتابًا من مكتبتك لتبدأ.",
  continue: "تابع القراءة", upNext: "بانتظار القراءة",
  last5: "آخر ٥ أسابيع", analytics: "الإحصاءات", less: "أقل", more: "أكثر",
  loadFailed: "تعذّر تحميل وقت قراءتك.", tryAgain: "حاول مرة أخرى",
  noReading: "لم تقرأ بعد. سيظهر وقتك هنا بدءًا من الصفحة الأولى.",
  today: "اليوم", thisWeek: "هذا الأسبوع", streak: "سلسلة القراءة", longest: "أطول سلسلة", allTime: "الإجمالي",
});
