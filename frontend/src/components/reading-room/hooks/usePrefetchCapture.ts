import { useEffect, type Dispatch, type MutableRefObject, type RefObject, type SetStateAction } from "react";
import { toast } from "@/hooks/use-toast";
import apiService from "@/services/apiService";
import type { Book } from "@/contexts/BooksContext";
import { BASE_VOICE_NAME } from "./useVoiceChoice";
import { isBlankCanvas } from "../blankPage";
import { tt } from "./pageAudioToasts";

export interface PrefetchedAudioData {
  audio: HTMLAudioElement;
  url: string;
  duration: number;
  pageNumber: number;
}

interface UsePrefetchCaptureParams {
  prefetchPageNumber: number | null;
  prefetchPageRef: RefObject<HTMLDivElement>;
  currentBook: Book | null;
  prefetchAbortController: MutableRefObject<AbortController | null>;
  emptyPagesRef: MutableRefObject<Set<number>>;
  nextReadablePage: (from: number) => number | null;
  activePersonaIdRef: RefObject<string | null>;
  prefetchedAudio: Map<number, PrefetchedAudioData>;
  setPrefetchedAudio: Dispatch<SetStateAction<Map<number, PrefetchedAudioData>>>;
  setIsPrefetching: (value: boolean) => void;
  setPrefetchPageNumber: (page: number | null) => void;
}

/** Captures the hidden prefetch page once it renders, then fetches its text and audio ahead of time. */
export const usePrefetchCapture = ({
  prefetchPageNumber,
  prefetchPageRef,
  currentBook,
  prefetchAbortController,
  emptyPagesRef,
  nextReadablePage,
  activePersonaIdRef,
  prefetchedAudio,
  setPrefetchedAudio,
  setIsPrefetching,
  setPrefetchPageNumber,
}: UsePrefetchCaptureParams) => {
  // Effect to capture and process the hidden prefetch page once it's rendered
  useEffect(() => {
    const processPrefetchPage = async () => {
      if (!prefetchPageNumber || !prefetchPageRef.current || !currentBook) {
        return;
      }

      // Check if prefetch was aborted
      if (prefetchAbortController.current?.signal.aborted) {
        setIsPrefetching(false);
        setPrefetchPageNumber(null);
        return;
      }

      // Set when this page has nothing to read, so the prefetch moves on to the next one
      let skipTo: number | null = null;

      try {
        // Wait for the hidden page to render
        await new Promise(resolve => setTimeout(resolve, 1500));

        // Check again if aborted during wait
        if (prefetchAbortController.current?.signal.aborted) {
          return;
        }

        // Capture the hidden page
        const prefetchCanvas = prefetchPageRef.current.querySelector('canvas');
        if (!prefetchCanvas) {
          console.warn('Prefetch: Could not find canvas for page', prefetchPageNumber);
          return;
        }

        // Create a new canvas and copy the PDF canvas content
        const canvas = document.createElement('canvas');
        canvas.width = prefetchCanvas.width;
        canvas.height = prefetchCanvas.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          console.warn('Prefetch: Could not get canvas context');
          return;
        }
        ctx.drawImage(prefetchCanvas, 0, 0);

        if (isBlankCanvas(canvas)) {
          emptyPagesRef.current.add(prefetchPageNumber);
          skipTo = nextReadablePage(prefetchPageNumber + 1);
          return;
        }
        const imageBase64 = canvas.toDataURL('image/png');

        // Get text from API (will use cache if available)
        const textResponse = await apiService.getCachedPageText(
          currentBook.id, 
          prefetchPageNumber, 
          imageBase64
        );

        if (prefetchAbortController.current?.signal.aborted) {
          return;
        }

        const textData = textResponse.text;
        let pageText = '';
        if (textData.header?.trim()) {
          pageText += textData.header.trim() + '\n\n';
        }
        if (textData.body?.trim()) {
          pageText += textData.body.trim();
        }

        if (!pageText.trim()) {
          emptyPagesRef.current.add(prefetchPageNumber);
          skipTo = nextReadablePage(prefetchPageNumber + 1);
          return;
        }

        // Get audio from API (will use cache if available)
        const requestedPersonaId = activePersonaIdRef.current;
        const audioResponse = await apiService.getCachedPageAudio(
          currentBook.id,
          prefetchPageNumber,
          pageText,
          BASE_VOICE_NAME,
          false,
          requestedPersonaId
        );

        if (prefetchAbortController.current?.signal.aborted) {
          return;
        }

        // Voice changed while the request was in flight - discard the stale audio
        if (requestedPersonaId !== activePersonaIdRef.current) {
          return;
        }

        if (!audioResponse?.audioUrl) {
          console.warn('Prefetch: No audio URL returned for page', prefetchPageNumber);
          return;
        }

        // Create and preload the audio element
        const prefetchedAudioElement = new Audio(audioResponse.audioUrl);
        
        // Wait for audio to be ready
        await new Promise<void>((resolve, reject) => {
          prefetchedAudioElement.addEventListener('loadedmetadata', () => resolve());
          prefetchedAudioElement.addEventListener('error', () => reject(new Error('Audio load failed')));
          prefetchedAudioElement.load();
        });

        // Store the prefetched audio
        const prefetchData: PrefetchedAudioData = {
          audio: prefetchedAudioElement,
          url: audioResponse.audioUrl,
          duration: prefetchedAudioElement.duration,
          pageNumber: prefetchPageNumber,
        };

        setPrefetchedAudio(prev => {
          const newMap = new Map(prev);
          newMap.set(prefetchPageNumber, prefetchData);
          return newMap;
        });

        // Only show toast for newly generated audio, not cached
        if (!audioResponse.cached) {
          toast({
            title: tt().nextReady,
            description: tt().nextReadyBody(prefetchPageNumber),
            duration: 2000,
          });
        }

      } catch (error) {
        if (error instanceof Error && error.name !== 'AbortError') {
          console.warn('Prefetch failed for page', prefetchPageNumber, error);
        }
      } finally {
        // A cancelled prefetch has already cleared the controller, so it never chains
        const stillActive = prefetchAbortController.current && !prefetchAbortController.current.signal.aborted;
        if (skipTo && stillActive && !prefetchedAudio.has(skipTo)) {
          prefetchAbortController.current = new AbortController();
          setPrefetchPageNumber(skipTo);
        } else {
          setIsPrefetching(false);
          setPrefetchPageNumber(null);
          prefetchAbortController.current = null;
        }
      }
    };

    processPrefetchPage();
  }, [prefetchPageNumber, currentBook]);
};
