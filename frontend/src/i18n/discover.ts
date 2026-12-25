import { defineCopy } from "./define";
import { count, num, type PluralForms } from "./format";

const starForms = {
  en: { one: "{n} star", other: "{n} stars" },
  ar: { one: "نجمة واحدة", two: "نجمتان", few: "{n} نجوم", many: "{n} نجمة", other: "{n} نجمة" },
} satisfies Record<string, PluralForms>;

const minuteForms = {
  en: { other: "{n} min" },
  ar: { one: "دقيقة واحدة", two: "دقيقتين", few: "{n} دقائق", many: "{n} دقيقة", other: "{n} دقيقة" },
} satisfies Record<string, PluralForms>;

export const DISCOVER = defineCopy({
  title: "Discover", description: "Books other readers have shared",
  searchPlaceholder: "Search by title, author or description", searchLabel: "Search shared books",
  clearSearch: "Clear search",
  sortLabel: "Sort books", sorts: { newest: "Newest", top: "Top rated" }, all: "All",
  loadFailed: "Shared books could not be loaded.", tryAgain: "Try again",
  noMatch: "No shared books match your search.", noneShared: "No books have been shared yet.",
  shareHint: "Share one of yours from the Library.", loadMore: "Load more",
  noRatings: "No ratings yet", listen: "Listen", read: "Read", noCover: "No Cover", inLibrary: "In your library",
  sharedBy: "Shared by", uncategorised: "Uncategorised",
  cardLabel: (title: string) => `${title}, details`,
  unknownAuthor: "Unknown author", coverOf: (title: string) => `Cover of ${title}`, noDescription: "No description.",
  pages: "Pages", open: "Open", addToLibrary: "Add to library", report: "Report",
  addFailed: "Could not add the book", addFailedBody: "Sign in and try again.",
  reviews: "Reviews", reviewsFailed: "Reviews could not be loaded.", noReviews: "No reviews yet.", reader: "A reader",
  loadMoreReviews: "Load more reviews",
  starsOutOf: (value: number) => `${value} out of 5 stars`,
  stars: (value: number) => count(value, "en", starForms.en),
  yourRating: "Your rating", review: "Review (optional)", reviewPlaceholder: "What did you think of this book?",
  save: "Save", ratingSaved: "Rating saved", ratingRemoved: "Rating removed",
  saveFailed: "Could not save your rating", removeFailed: "Could not remove your rating", tryLater: "Try again in a moment.",
  reasons: { copyright: "Copyright", inappropriate: "Inappropriate", broken: "Broken or unreadable", other: "Other" },
  reportTitle: ['Report "', '"'], reportQuestion: "What is wrong with this book?", reason: "Reason",
  note: "Note (optional)", submit: "Submit", reportSent: "Report sent", reportThanks: "Thank you for letting us know.",
  reportFailed: "The report could not be sent. Try again.",
  counter: (used: number, max: number) => `${used}/${max}`,
  audioReady: (pages: string, single: boolean, minutes: number) =>
    `Audio ready: ${single ? "page" : "pages"} ${pages}, about ${count(minutes, "en", minuteForms.en)}`,
  listSeparator: ", ", andMore: (pages: string) => `${pages} and more`, voice: "Voice:",
})({
  title: "استكشف", description: "كتب شاركها قرّاء آخرون",
  searchPlaceholder: "ابحث بالعنوان أو المؤلف أو الوصف", searchLabel: "ابحث في الكتب المشاركة",
  clearSearch: "مسح البحث",
  sortLabel: "ترتيب الكتب", sorts: { newest: "الأحدث", top: "الأعلى تقييمًا" }, all: "الكل",
  loadFailed: "تعذّر تحميل الكتب المشاركة.", tryAgain: "أعد المحاولة",
  noMatch: "لا توجد كتب مشاركة تطابق بحثك.", noneShared: "لم يُشارَك أي كتاب بعد.",
  shareHint: "شارك أحد كتبك من المكتبة.", loadMore: "عرض المزيد",
  noRatings: "لا تقييمات بعد", listen: "استماع", read: "قراءة", noCover: "بلا غلاف", inLibrary: "في مكتبتك",
  sharedBy: "شاركه", uncategorised: "بلا تصنيف",
  cardLabel: (title: string) => `${title}، التفاصيل`,
  unknownAuthor: "مؤلف غير معروف", coverOf: (title: string) => `غلاف «${title}»`, noDescription: "لا يوجد وصف.",
  pages: "الصفحات", open: "فتح", addToLibrary: "إضافة إلى المكتبة", report: "إبلاغ",
  addFailed: "تعذّرت إضافة الكتاب", addFailedBody: "سجّل الدخول ثم أعد المحاولة.",
  reviews: "المراجعات", reviewsFailed: "تعذّر تحميل المراجعات.", noReviews: "لا مراجعات بعد.", reader: "قارئ",
  loadMoreReviews: "عرض المزيد من المراجعات",
  starsOutOf: (value: number) => `${num(value, "ar")} من ٥ نجوم`,
  stars: (value: number) => count(value, "ar", starForms.ar),
  yourRating: "تقييمك", review: "مراجعة (اختيارية)", reviewPlaceholder: "ما رأيك في هذا الكتاب؟",
  save: "حفظ", ratingSaved: "حُفظ تقييمك", ratingRemoved: "أُزيل تقييمك",
  saveFailed: "تعذّر حفظ تقييمك", removeFailed: "تعذّرت إزالة تقييمك", tryLater: "أعد المحاولة بعد قليل.",
  reasons: { copyright: "حقوق النشر", inappropriate: "محتوى غير لائق", broken: "ملف معطوب أو غير مقروء", other: "أخرى" },
  reportTitle: ["الإبلاغ عن «", "»"], reportQuestion: "ما المشكلة في هذا الكتاب؟", reason: "السبب",
  note: "ملاحظة (اختيارية)", submit: "إرسال", reportSent: "أُرسل البلاغ", reportThanks: "شكرًا لإبلاغنا.",
  reportFailed: "تعذّر إرسال البلاغ. أعد المحاولة.",
  counter: (used: number, max: number) => `${num(used, "ar")}/${num(max, "ar")}`,
  audioReady: (pages: string, single: boolean, minutes: number) =>
    `الصوت جاهز: ${single ? "الصفحة" : "الصفحات"} ${pages}، نحو ${count(minutes, "ar", minuteForms.ar)}`,
  listSeparator: "، ", andMore: (pages: string) => `${pages} وغيرها`, voice: "الصوت:",
});
