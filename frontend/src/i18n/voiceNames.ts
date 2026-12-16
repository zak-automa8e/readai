import { defineCopy } from "./define";

/**
 * Display names for the Gemini base voices. Only the display changes: requests always
 * send the voice id (the English key), which is what Gemini expects.
 */
export const VOICE_NAMES = defineCopy<Record<string, string>>({
  Enceladus: "Enceladus", Lapetus: "Iapetus", Algieba: "Algieba", Algenib: "Algenib",
  Alnilam: "Alnilam", Schedar: "Schedar", Sadaltager: "Sadaltager",
})({
  Enceladus: "إنسيلادوس", Lapetus: "يابيتوس", Algieba: "ألجيبا", Algenib: "ألجنيب",
  Alnilam: "ألنيلام", Schedar: "شيدار", Sadaltager: "سعد التاجر",
});

/** A voice id, or a persona named after one, shown in the given language; other names pass through. */
export const voiceLabel = (names: Record<string, string>, name: string) => names[name] ?? name;
