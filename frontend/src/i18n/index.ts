import { useMemo } from "react";
import { useUI, type Lang } from "@/contexts/UIContext";
import { COMMON } from "./common";
import { SIDEBAR } from "./sidebar";
import { HOME } from "./home";
import { LIBRARY } from "./library";
import { BOOK_DIALOGS } from "./bookDialogs";
import { DISCOVER } from "./discover";
import { VOICE } from "./voice";
import { ANALYTICS } from "./analytics";
import { SETTINGS } from "./settings";
import { READER_COPY } from "./readerCopy";
import { VOICE_NAMES } from "./voiceNames";

export { count, num, decimal, localeOf } from "./format";
export { voiceLabel } from "./voiceNames";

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
  discover: DISCOVER[lang],
  voice: VOICE[lang],
  analytics: ANALYTICS[lang],
  settings: SETTINGS[lang],
  reader: READER_COPY[lang],
  voiceNames: VOICE_NAMES[lang],
});

/** For code outside React (toasts raised by a context); UIProvider keeps <html lang> current. */
export const currentCopy = () => copyFor(document.documentElement.lang === "ar" ? "ar" : "en");

/** The copy for the interface language; switching language re-renders every caller. */
export const useT = () => {
  const { lang } = useUI();
  return useMemo(() => copyFor(lang), [lang]);
};
