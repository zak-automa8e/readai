import { useState, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { voicePersonaService } from "@/services/voicePersonaService";
import type { Book } from "@/contexts/BooksContext";

export const BASE_VOICE_NAME = 'Sadaltager';
export const BASE_VOICE_OPTION = 'base-voice';
/** The voice the book was shared in. Sent to the server as the voicePersonaId; it is not a persona. */
export const BOOK_NARRATOR_OPTION = 'book-narrator';

export const useVoiceChoice = (book: Book | null | undefined) => {
  // Voice selection: null follows the default (the book's voice for a reader, else the user's default persona),
  // BASE_VOICE_OPTION forces the base voice
  const [voiceChoice, setVoiceChoice] = useState<string | null>(null);
  const { data: personas, isLoading: isLoadingPersonas } = useQuery({
    queryKey: ['voice-personas', 'my'],
    queryFn: voicePersonaService.getMyPersonas,
    retry: false
  });
  const narratorName = typeof book?.narrator_name === 'string' ? book.narrator_name : null;
  const hasNarrator = narratorName !== null;
  const useNarrator = hasNarrator && (voiceChoice === BOOK_NARRATOR_OPTION || (voiceChoice === null && !book?.is_owner));
  const defaultPersona = personas?.find(p => p.is_default);
  const chosenPersona = personas?.find(p => p.id === voiceChoice);
  const personaId =
    voiceChoice === BASE_VOICE_OPTION ? null : (chosenPersona ?? defaultPersona)?.id ?? null;
  const activePersonaId = useNarrator ? BOOK_NARRATOR_OPTION : personaId;
  const voiceSelectValue = activePersonaId ?? BASE_VOICE_OPTION;
  // Read at request time so prefetch and playback always use the latest selection
  const activePersonaIdRef = useRef<string | null>(null);
  activePersonaIdRef.current = activePersonaId;
  // The page player (Read mode) has no book voice; it reads with the reader's own choice
  const pagePersonaIdRef = useRef<string | null>(null);
  pagePersonaIdRef.current = personaId;

  return {
    setVoiceChoice,
    personas,
    isLoadingPersonas,
    activePersonaId,
    voiceSelectValue,
    activePersonaIdRef,
    pagePersonaId: personaId,
    pagePersonaIdRef,
    narratorName,
    hasNarrator,
  };
};
