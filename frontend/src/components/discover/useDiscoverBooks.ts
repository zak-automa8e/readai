import { useEffect, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { discoverService, type DiscoverQuery } from "@/services/discoverService";

const SEARCH_DELAY_MS = 300;

/** The text, held back until typing pauses, so each keystroke does not send a request. */
export const useDebouncedValue = (value: string, delay = SEARCH_DELAY_MS) => {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
};

export const DISCOVER_QUERY_KEY = ["discover"] as const;

/** Public books for the current search, category and sort, one page at a time. */
export const useDiscoverBooks = (query: DiscoverQuery) =>
  useInfiniteQuery({
    queryKey: [...DISCOVER_QUERY_KEY, query],
    queryFn: ({ pageParam }) => discoverService.listPublicBooks(query, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.pagination.hasMore ? last.pagination.page + 1 : undefined),
    staleTime: 30_000,
  });
