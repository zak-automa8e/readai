import { useMemo } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Stars } from "./StarRating";
import { useBookReviews } from "./useBookReviews";
import { YourRating } from "./YourRating";

const formatDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });

interface BookReviewsProps {
  bookId: string;
  /** The reader has the book and does not own it, so they can rate it. */
  canRate: boolean;
}

/** The reviews of one book, newest first, with the reader's own rating above them when they can rate. */
export function BookReviews({ bookId, canRate }: BookReviewsProps) {
  const query = useBookReviews(bookId);
  const reviews = useMemo(() => query.data?.pages.flatMap((page) => page.reviews) ?? [], [query.data]);
  const mine = query.data?.pages[0]?.mine ?? null;

  return (
    <div className="space-y-6">
      {canRate && !query.isPending && <YourRating bookId={bookId} mine={mine} />}

      <section className="space-y-3" aria-labelledby="book-reviews-heading">
        <h3 id="book-reviews-heading" className="text-sm font-medium text-foreground">Reviews</h3>

        {query.isPending ? (
          <div className="space-y-3" aria-busy="true">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : query.isError && !query.data ? (
          <div role="alert" className="space-y-2">
            <p className="text-sm text-muted-foreground">Reviews could not be loaded.</p>
            <Button variant="outline" size="sm" onClick={() => query.refetch()}>Try again</Button>
          </div>
        ) : reviews.length === 0 ? (
          <p className="text-sm text-muted-foreground">No reviews yet.</p>
        ) : (
          <ul className="space-y-4">
            {reviews.map((review, index) => (
              <li key={`${review.updatedAt}-${index}`} className="space-y-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <Stars value={review.rating} />
                  <span className="text-foreground">{review.reviewer || "A reader"}</span>
                  <span>{formatDate(review.updatedAt)}</span>
                </div>
                {review.review && <p className="text-sm text-foreground whitespace-pre-line break-words">{review.review}</p>}
              </li>
            ))}
          </ul>
        )}

        {query.hasNextPage && (
          <Button variant="outline" size="sm" disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
            {query.isFetchingNextPage && <Loader2 className="h-4 w-4 me-2 animate-spin" aria-hidden="true" />}
            Load more reviews
          </Button>
        )}
      </section>
    </div>
  );
}
