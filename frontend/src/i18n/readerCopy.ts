import { READER } from "./reader";
import { READER_PLAYER } from "./readerPlayer";
import { READER_ASSISTANT } from "./readerAssistant";
import { READER_VIEW } from "./readerView";

/** Every reading-room area in one place, so index.ts needs a single line. */
export const READER_COPY = {
  en: { room: READER.en, player: READER_PLAYER.en, assistant: READER_ASSISTANT.en, view: READER_VIEW.en },
  ar: { room: READER.ar, player: READER_PLAYER.ar, assistant: READER_ASSISTANT.ar, view: READER_VIEW.ar },
};
