import { currentCopy } from "@/i18n";

/** The legacy page player's toast wording in the interface language, read when a toast is raised. */
export const tt = () => currentCopy().reader.view.toasts;

/** Title and description for a failed page request: the daily limit in the reader's words, else the server's message. */
export const failure = (title: string, message: string) =>
  message === "DAILY_LIMIT_REACHED" ? { title: tt().limitTitle, description: tt().limitBody } : { title, description: message };
