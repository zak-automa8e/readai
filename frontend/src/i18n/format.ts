import type { Lang } from "@/contexts/UIContext";

/** Arabic-Indic digits and the Gregorian calendar for Arabic; the browser default for English. */
export const localeOf = (lang: Lang) => (lang === "ar" ? "ar-u-ca-gregory-nu-arab" : undefined);

export const num = (n: number, lang: Lang) => new Intl.NumberFormat(localeOf(lang)).format(n);

/** One string per plural category; "{n}" stands for the formatted number. Arabic uses all six. */
export type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

export const count = (n: number, lang: Lang, forms: PluralForms) => {
  const form = forms[new Intl.PluralRules(lang).select(n)] ?? forms.other;
  return form.replace("{n}", num(n, lang));
};

/** A number with a fixed count of decimals, e.g. a rating average: "4.5" or "٤٫٥". */
export const decimal = (n: number, lang: Lang, digits = 1) =>
  new Intl.NumberFormat(localeOf(lang), { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
