import { useInfiniteQuery } from "@tanstack/react-query";
import { discoverService } from "@/services/discoverService";
import { DISCOVER_QUERY_KEY } from "./useDiscoverBooks";

/** A public book's reviews, ten at a time. The key sits under the Discover key, so one invalidation refreshes cards and reviews. */
export const useBookReviews = (bookId: string) =>
  useInfiniteQuery({
    queryKey: [...DISCOVER_QUERY_KEY, "reviews", bookId],
    queryFn: ({ pageParam }) => discoverService.listReviews(bookId, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.pagination.hasMore ? last.pagination.page + 1 : undefined),
  });
