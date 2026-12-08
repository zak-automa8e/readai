import { useQuery } from "@tanstack/react-query";
import { readingService } from "@/services/readingService";

/** The reader's recorded time. Refetched on each visit, since the reader adds to it in the background. */
export const useReadingStats = (days = 30) =>
  useQuery({
    queryKey: ["reading-stats", days],
    queryFn: () => readingService.getStats(days),
    staleTime: 30_000,
    refetchOnMount: "always",
  });
