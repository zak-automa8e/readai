import { defineCopy } from "./define";

export const VOICE = defineCopy({
  title: "Voice Studio", loadingDescription: "Loading your voices...", description: "Manage and customize your reading voices",
  mine: "My Personas", create: "Create New Persona", none: "You haven't created any voice personas yet.", getStarted: "Get Started",
  noDescription: "No description provided.", preview: "Preview", selected: "Selected Voice", isDefault: "Default",
  promptLogic: "Prompt Logic:",
  promptBody: (pace: string, tone: string, emotion: string) => ` Read in a ${pace} pace, with a ${tone} tone and ${emotion} emotion.`,
  stop: "Stop", playPreview: "Play Preview", setDefault: "Set as Default",
  usage: "Usage", usageFailed: "Couldn't load usage.", tryAgain: "Try again", loading: "Loading…",
  minutesListened: "Minutes listened", books: "Books", lastListened: "Last listened", notYet: "Not yet",
  usageNote: "Counts minutes heard with this voice's current settings. Editing the voice starts the count again.",
  confirmDelete: "Are you sure you want to delete this persona?",
  deleted: "Persona deleted", deleteFailed: "Failed to delete persona", updated: "Persona updated",
  generating: "Generating preview...", previewFailed: "Could not play preview", playbackFailed: "Playback failed",
  /** How a stored pace, tone or emotion reads on a card and in the prompt line. */
  values: {
    slow: "slow", normal: "normal", fast: "fast",
    neutral: "neutral", warm: "warm", professional: "professional", dramatic: "dramatic",
    calm: "calm", enthusiastic: "enthusiastic", serious: "serious", gentle: "gentle",
  } as Record<string, string>,
  modal: {
    edit: "Edit Persona", create: "Create New Persona", description: "Customize your AI reading voice. Adjust pace, tone, and emotion.",
    name: "Name", namePlaceholder: "e.g. My Narrator", baseVoice: "Base Voice",
    baseVoices: {
      Enceladus: "General", Lapetus: "Calm", Algieba: "Expressive", Algenib: "Professional", Alnilam: "Authoritative", Schedar: "Warm",
    } as Record<string, string>,
    optionalDescription: "Description (Optional)", descriptionPlaceholder: "Briefly describe this persona...",
    pace: "Pace", tone: "Tone", emotion: "Emotion",
    options: {
      slow: "Slow", normal: "Normal", fast: "Fast",
      neutral: "Neutral", warm: "Warm", professional: "Professional", dramatic: "Dramatic",
      calm: "Calm", enthusiastic: "Enthusiastic", serious: "Serious", gentle: "Gentle",
    } as Record<string, string>,
    previewReady: "Preview ready", previewNotGenerated: "Preview not generated", test: "Test Voice", save: "Save Persona",
    rateLimit: "Daily preview limit reached. Please try again tomorrow.", previewFailed: "Failed to generate preview",
    nameRequired: "Please enter a persona name", savedUpdated: "Persona updated!", savedCreated: "Persona created!", saveFailed: "Failed to save persona",
  },
})({
  title: "استوديو الأصوات", loadingDescription: "جارٍ تحميل أصواتك…", description: "أدر أصوات القراءة وخصّصها",
  mine: "أصواتي", create: "إنشاء صوت جديد", none: "لم تنشئ أي صوت بعد.", getStarted: "ابدأ الآن",
  noDescription: "لا يوجد وصف.", preview: "معاينة", selected: "الصوت المحدد", isDefault: "افتراضي",
  promptLogic: "وصف الأداء:",
  promptBody: (pace: string, tone: string, emotion: string) => ` يُقرأ النص بإيقاع ${pace} ونبرة ${tone} وانفعال ${emotion}.`,
  stop: "إيقاف", playPreview: "تشغيل المعاينة", setDefault: "اجعله الافتراضي",
  usage: "الاستخدام", usageFailed: "تعذّر تحميل بيانات الاستخدام.", tryAgain: "أعد المحاولة", loading: "جارٍ التحميل…",
  minutesListened: "الدقائق المسموعة", books: "الكتب", lastListened: "آخر استماع", notYet: "لم يحدث بعد",
  usageNote: "تُحتسب الدقائق المسموعة بالإعدادات الحالية لهذا الصوت. وعند تعديل الصوت يبدأ العدّ من جديد.",
  confirmDelete: "هل تريد حذف هذا الصوت؟",
  deleted: "حُذف الصوت", deleteFailed: "تعذّر حذف الصوت", updated: "حُدّث الصوت",
  generating: "جارٍ إنشاء المعاينة…", previewFailed: "تعذّر تشغيل المعاينة", playbackFailed: "تعذّر التشغيل",
  values: {
    slow: "بطيء", normal: "معتدل", fast: "سريع",
    neutral: "محايدة", warm: "دافئة", professional: "مهنية", dramatic: "درامية",
    calm: "هادئ", enthusiastic: "متحمّس", serious: "جاد", gentle: "لطيف",
  },
  modal: {
    edit: "تعديل الصوت", create: "إنشاء صوت جديد", description: "خصّص صوت القراءة الآلي: اضبط الإيقاع والنبرة والانفعال.",
    name: "الاسم", namePlaceholder: "مثال: الراوي الهادئ", baseVoice: "الصوت الأساسي",
    baseVoices: {
      Enceladus: "عام", Lapetus: "هادئ", Algieba: "معبّر", Algenib: "مهني", Alnilam: "حازم", Schedar: "دافئ",
    },
    optionalDescription: "الوصف (اختياري)", descriptionPlaceholder: "صف هذا الصوت باختصار…",
    pace: "الإيقاع", tone: "النبرة", emotion: "الانفعال",
    options: {
      slow: "بطيء", normal: "معتدل", fast: "سريع",
      neutral: "محايدة", warm: "دافئة", professional: "مهنية", dramatic: "درامية",
      calm: "هادئ", enthusiastic: "متحمّس", serious: "جاد", gentle: "لطيف",
    },
    previewReady: "المعاينة جاهزة", previewNotGenerated: "لم تُنشأ المعاينة بعد", test: "جرّب الصوت", save: "حفظ الصوت",
    rateLimit: "بلغت حدّ المعاينات اليومي. حاول مجددًا غدًا.", previewFailed: "تعذّر إنشاء المعاينة",
    nameRequired: "أدخل اسمًا للصوت", savedUpdated: "حُدّث الصوت", savedCreated: "أُنشئ الصوت", saveFailed: "تعذّر حفظ الصوت",
  },
});
