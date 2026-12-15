import guide from "./guideLines.json";

/** /welcome wording, English and Arabic. The spoken lines live in guideLines.json. */
export const WELCOME_COPY = {
  en: {
    titles: ["Choose your language", "Choose a reading voice", "Add your first book"],
    subs: [
      "The guide and the menus will use it.",
      "Tap a voice to hear it. Change it any time in Voice Studio.",
      "It starts reading to you as soon as it opens.",
    ],
    stepOf: (n: number) => `Step ${n} of 3`,
    langSub: { en: "Guide and menus in English", ar: "Guide and menus in Arabic" },
    upload: "Upload a PDF", uploadSub: "From your device. Read page by page.", uploading: "Uploading…",
    sample: "Start with the sample", sampleSub: "Disease and Cure, Ibn al-Qayyim (in Arabic). Already voiced.",
    adding: "Adding to your library…",
    next: "Continue", back: "Back", start: "Start reading",
    isDefault: "Your default", hear: "Hear this voice", replay: "Replay",
    failed: "Could not add the book", failedHint: "Check your connection and try again.",
    noSample: "The sample book is not set up yet.",
  },
  ar: {
    titles: ["اختر لغتك", "اختر صوت القراءة", "أضف أول كتاب"],
    subs: [
      "سيستخدمها الدليل والقوائم.",
      "اضغط على صوتٍ لتسمعه. يمكنك تغييره متى شئت من استوديو الأصوات.",
      "يبدأ بالقراءة لك فور فتحه.",
    ],
    stepOf: (n: number) => `الخطوة ${"١٢٣"[n - 1]} من ٣`,
    langSub: { en: "الدليل والقوائم بالإنجليزية", ar: "الدليل والقوائم بالعربية" },
    upload: "ارفع ملف PDF", uploadSub: "من جهازك. يُقرأ صفحةً بعد صفحة.", uploading: "جارٍ الرفع…",
    sample: "ابدأ بالكتاب التجريبي", sampleSub: "الداء والدواء، ابن قيم الجوزية. مسجَّلٌ مسبقًا.",
    adding: "جارٍ الإضافة إلى مكتبتك…",
    next: "متابعة", back: "رجوع", start: "ابدأ القراءة",
    isDefault: "صوتك الافتراضي", hear: "استمع إلى هذا الصوت", replay: "أعد الاستماع",
    failed: "تعذّرت إضافة الكتاب", failedHint: "تحقّق من الاتصال وحاول مرة أخرى.",
    noSample: "لم يُعدّ الكتاب التجريبي بعد.",
  },
};

export type WelcomeCopy = (typeof WELCOME_COPY)["en"];

export type GuideLang = "en" | "ar";

/** The guide line for a step (0 to 3), in the page language. */
export const guideLine = (step: number, lang: GuideLang) =>
  guide.lines.find((line) => line.id === `guide-${step + 1}-${lang}`)?.text ?? "";

export const guideClipId = (step: number, lang: GuideLang) => `guide-${step + 1}-${lang}`;

/** The four voices offered, with the settings their persona is created with. */
export const VOICES = guide.voices;
export type OnboardingVoice = (typeof VOICES)[number];

export const sampleClipId = (voiceId: string, lang: GuideLang) => `voice-${voiceId.toLowerCase()}-${lang}`;
