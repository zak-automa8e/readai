import { defineCopy } from "./define";

const PLAN_NAMES: Record<string, string> = { free: "الخطة المجانية", basic: "الخطة الأساسية", pro: "الخطة الاحترافية" };

export const SIDEBAR = defineCopy({
  home: "Home", library: "Library", discover: "Discover", voices: "Voice Studio", analytics: "Analytics", settings: "Settings",
  plan: (_id: string, name: string) => `${name} plan`,
  account: "My Account", signOut: "Sign Out", user: "User",
})({
  home: "الرئيسية", library: "المكتبة", discover: "استكشف", voices: "استوديو الأصوات", analytics: "الإحصاءات", settings: "الإعدادات",
  plan: (id: string, name: string) => PLAN_NAMES[id] ?? `خطة ${name}`,
  account: "حسابي", signOut: "تسجيل الخروج", user: "مستخدم",
});
