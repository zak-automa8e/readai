import { useMemo } from "react";
import { useUI, type Lang } from "@/contexts/UIContext";
import { COMMON } from "./common";
import { SIDEBAR } from "./sidebar";
import { HOME } from "./home";
import { LIBRARY } from "./library";
import { BOOK_DIALOGS } from "./bookDialogs";

export { count, num, localeOf } from "./format";

/** The copy of every area in one language. */
export const copyFor = (lang: Lang) => ({
  lang,
  /** For Radix parts (tabs, menus, select, radios) that read `dir` from a prop, not the page. */
  dir: lang === "ar" ? ("rtl" as const) : ("ltr" as const),
  common: COMMON[lang],
  sidebar: SIDEBAR[lang],
  home: HOME[lang],
  library: LIBRARY[lang],
  dialogs: BOOK_DIALOGS[lang],
});

/** For code outside React (toasts raised by a context); UIProvider keeps <html lang> current. */
export const currentCopy = () => copyFor(document.documentElement.lang === "ar" ? "ar" : "en");

/** The copy for the interface language; switching language re-renders every caller. */
export const useT = () => {
  const { lang } = useUI();
  return useMemo(() => copyFor(lang), [lang]);
};
