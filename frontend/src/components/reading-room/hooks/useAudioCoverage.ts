import { useQuery } from "@tanstack/react-query";
import { listeningService } from "@/services/listeningService";
import type { Book } from "@/contexts/BooksContext";

/** The pages already voiced, asked only for a book that has a shared voice. */
export const useAudioCoverage = (book: Book) =>
  useQuery({
    queryKey: ['audio-coverage', book.id],
    queryFn: () => listeningService.getCoverage(book.id),
    enabled: typeof book.narrator_name === 'string',
    staleTime: 60_000,
    retry: false,
  }).data;
