/** Login and sign-up wording, English and Arabic (the page follows the interface language). */
export const AUTH_COPY = {
  en: {
    in: "Sign in", inSub: "Pick up where you left off.",
    up: "Create your account", upSub: "Read your books, or listen to them.",
    name: "Your name", email: "Email", pass: "Password", show: "Show", hide: "Hide", hint: "At least 6 characters",
    goIn: "Sign in", goUp: "Create account", busyIn: "Signing in…", busyUp: "Creating account…",
    toUp: ["New to Narwi?", "Create an account"], toIn: ["Already have an account?", "Sign in"],
    short: "Use at least 6 characters for the password.",
    created: "Account created. Sign in with your email and password.",
    unexpected: "Something went wrong. Try again.",
    listen: "Listen to this page", pause: "Pause",
    caption: "Press play: Narwi reads the page and marks each passage as it goes.",
    source: "al-Jahiz, The Book of Animals",
    other: "العربية",
  },
  ar: {
    in: "تسجيل الدخول", inSub: "تابع من حيث توقفت.",
    up: "أنشئ حسابك", upSub: "اقرأ كتبك، أو استمع إليها.",
    name: "اسمك", email: "البريد الإلكتروني", pass: "كلمة المرور", show: "إظهار", hide: "إخفاء", hint: "٦ أحرف على الأقل",
    goIn: "دخول", goUp: "إنشاء الحساب", busyIn: "جارٍ الدخول…", busyUp: "جارٍ إنشاء الحساب…",
    toUp: ["جديد في نروي؟", "أنشئ حسابًا"], toIn: ["لديك حساب؟", "سجّل الدخول"],
    short: "اجعل كلمة المرور ٦ أحرف على الأقل.",
    created: "أُنشئ حسابك. سجّل الدخول ببريدك وكلمة المرور.",
    unexpected: "حدث خطأ ما. حاول مرة أخرى.",
    listen: "استمع إلى هذه الصفحة", pause: "إيقاف مؤقت",
    caption: "اضغط تشغيل: يقرأ نروي الصفحة ويعلّم كل مقطع وهو يقرؤه.",
    source: "الجاحظ، كتاب الحيوان",
    other: "English",
  },
};

export type AuthCopy = (typeof AUTH_COPY)["en"];
