import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { ListeningApiError } from "@/services/listeningService";
import { discoverService, REVIEW_MAX_LENGTH, type BookRating } from "@/services/discoverService";
import { useT } from "@/i18n";
import { StarPicker } from "./StarRating";
import { DISCOVER_QUERY_KEY } from "./useDiscoverBooks";

interface YourRatingProps {
  bookId: string;
  /** The reader's saved rating, null when they have not rated yet. */
  mine: BookRating | null;
}

/** The reader's own stars and review of a book: save, change or remove. */
export function YourRating({ bookId, mine }: YourRatingProps) {
  const queryClient = useQueryClient();
  const { common, discover: t } = useT();
  const failure = (title: string, error: unknown) =>
    toast({
      title,
      description: error instanceof ListeningApiError ? error.message : t.tryLater,
      variant: "destructive",
    });
  const [rating, setRating] = useState(mine?.rating ?? 0);
  const [review, setReview] = useState(mine?.review ?? "");

  useEffect(() => {
    setRating(mine?.rating ?? 0);
    setReview(mine?.review ?? "");
  }, [mine?.rating, mine?.review, mine?.updatedAt]);

  // Cards, their average and count, and the reviews list all sit under the Discover key
  const refresh = () => queryClient.invalidateQueries({ queryKey: DISCOVER_QUERY_KEY });

  const save = useMutation({
    mutationFn: () => discoverService.setRating(bookId, { rating, review }),
    onSuccess: () => {
      toast({ title: t.ratingSaved });
      return refresh();
    },
    onError: (error) => failure(t.saveFailed, error),
  });

  const remove = useMutation({
    mutationFn: () => discoverService.removeRating(bookId),
    onSuccess: () => {
      setRating(0);
      setReview("");
      toast({ title: t.ratingRemoved });
      return refresh();
    },
    onError: (error) => failure(t.removeFailed, error),
  });

  const busy = save.isPending || remove.isPending;

  return (
    <section className="space-y-3" aria-labelledby="your-rating-heading">
      <h3 id="your-rating-heading" className="text-sm font-medium text-foreground">{t.yourRating}</h3>
      <StarPicker value={rating} onChange={setRating} disabled={busy} />
      <div className="space-y-1.5">
        <Label htmlFor="your-review" className="text-xs font-normal text-muted-foreground">{t.review}</Label>
        <Textarea
          id="your-review"
          value={review}
          maxLength={REVIEW_MAX_LENGTH}
          disabled={busy}
          onChange={(e) => setReview(e.target.value)}
          placeholder={t.reviewPlaceholder}
        />
        <p className="text-xs text-muted-foreground text-end"><bdi>{t.counter(review.length, REVIEW_MAX_LENGTH)}</bdi></p>
      </div>
      <div className="flex gap-2">
        <Button size="sm" disabled={busy || rating === 0} onClick={() => save.mutate()}>
          {save.isPending && <Loader2 className="h-4 w-4 me-2 animate-spin" aria-hidden="true" />}
          {t.save}
        </Button>
        {mine && (
          <Button size="sm" variant="outline" disabled={busy} onClick={() => remove.mutate()}>
            {remove.isPending && <Loader2 className="h-4 w-4 me-2 animate-spin" aria-hidden="true" />}
            {common.remove}
          </Button>
        )}
      </div>
    </section>
  );
}
