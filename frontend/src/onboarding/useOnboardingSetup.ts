import { useCallback, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useBooks } from "@/contexts/BooksContext";
import { toast } from "@/hooks/use-toast";
import { discoverService } from "@/services/discoverService";
import { ListeningApiError, listeningService } from "@/services/listeningService";
import { storePosition } from "@/components/reading-room/readingPosition";
import { voicePersonaService } from "@/services/voicePersonaService";
import type { BookChoice } from "./BookStep";
import { VOICES, type WelcomeCopy } from "./welcomeCopy";

/** The sample book (a public book of the owner's), set per deployment. */
const SAMPLE_BOOK_ID = import.meta.env.VITE_SAMPLE_BOOK_ID as string | undefined;
/** The sample's first page of the book itself (past cover and front matter). */
const SAMPLE_START_PAGE = Number(import.meta.env.VITE_SAMPLE_START_PAGE) || 1;

/**
 * What /welcome writes: the picked voice as the default persona, and the first book in the
 * library in Listen mode. Both are saved as they are chosen, so Start reading has nothing left to wait for.
 */
export const useOnboardingSetup = (t: WelcomeCopy) => {
  const { uploadPDF, setBookMode, refreshLibrary } = useBooks();
  const queryClient = useQueryClient();
  const [choice, setChoice] = useState<BookChoice | null>(null);
  const [busy, setBusy] = useState<"upload" | "sample" | null>(null);

  // One persona is made, then edited if the voice changes; saves run one after another
  const personaId = useRef<string | null>(null);
  const saving = useRef<Promise<void>>(Promise.resolve());

  const saveVoice = useCallback((voiceId: string) => {
    const voice = VOICES.find((v) => v.id === voiceId);
    if (!voice) return saving.current;
    const settings = {
      name: voice.id,
      base_voice_name: voice.id,
      pace: voice.pace as "normal",
      tone: voice.tone as "warm",
      emotion: voice.emotion as "calm",
      speaking_style: "narrative",
      is_default: true,
    };
    saving.current = saving.current.catch(() => {}).then(async () => {
      const saved = personaId.current
        ? await voicePersonaService.updatePersona(personaId.current, settings)
        : await voicePersonaService.createPersona(settings);
      personaId.current = saved.data.id;
      // The reader reads the voice list on arrival: hand it the new one, not an older empty list
      queryClient.setQueryData(["voice-personas", "my"], await voicePersonaService.getMyPersonas());
      void queryClient.invalidateQueries({ queryKey: ["voice-personas"] });
    });
    saving.current.catch(() => {});
    return saving.current;
  }, [queryClient]);

  const failed = (error: unknown) => {
    const detail = error instanceof Error && error.message ? error.message : t.failedHint;
    toast({ title: t.failed, description: detail, variant: "destructive" });
  };

  const addUpload = useCallback(async (file: File) => {
    if (file.type !== "application/pdf") return failed(new Error(t.failedHint));
    setBusy("upload");
    try {
      const book = await uploadPDF(file, { title: file.name.replace(/\.pdf$/i, "").replace(/[_-]/g, " "), mode: "listen" });
      setChoice({ kind: "upload", id: book.id, label: file.name });
    } catch (error) {
      failed(error);
    } finally {
      setBusy(null);
    }
  }, [uploadPDF, t]);

  const addSample = useCallback(async () => {
    if (!SAMPLE_BOOK_ID) return failed(new Error(t.noSample));
    setBusy("sample");
    try {
      try {
        await discoverService.addToLibrary(SAMPLE_BOOK_ID);
        // Open where the book itself begins, past its cover and front matter (only on a fresh add)
        if (SAMPLE_START_PAGE > 1) {
          await listeningService.saveReadingPosition(SAMPLE_BOOK_ID, SAMPLE_START_PAGE);
          storePosition(SAMPLE_BOOK_ID, { page: SAMPLE_START_PAGE, seq: null });
        }
      } catch (error) {
        // Already in the library is fine
        if (!(error instanceof ListeningApiError && error.status === 409)) throw error;
      }
      await refreshLibrary();
      await setBookMode(SAMPLE_BOOK_ID, "listen");
      setChoice({ kind: "sample", id: SAMPLE_BOOK_ID, label: t.sample });
    } catch (error) {
      failed(error);
    } finally {
      setBusy(null);
    }
  }, [refreshLibrary, setBookMode, t]);

  return { choice, busy, saveVoice, addUpload, addSample, voiceSaved: () => saving.current };
};
