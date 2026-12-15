import { Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n";

const STARS = [1, 2, 3, 4, 5];

/** A read-only row of five stars, filled up to the whole-number rating. */
export const Stars = ({ value }: { value: number }) => {
  const { discover: t } = useT();
  return (
    <span className="flex items-center gap-0.5" role="img" aria-label={t.starsOutOf(value)}>
      {STARS.map((n) => (
        <Star key={n} className={cn("h-3.5 w-3.5", n <= value ? "fill-current text-foreground" : "text-muted-foreground/50")} aria-hidden="true" />
      ))}
    </span>
  );
};

interface StarPickerProps {
  value: number;
  onChange: (rating: number) => void;
  disabled?: boolean;
}

/** Choose 1 to 5 stars; 0 means nothing chosen yet. */
export const StarPicker = ({ value, onChange, disabled }: StarPickerProps) => {
  const { discover: t } = useT();
  return (
    <div role="radiogroup" aria-label={t.yourRating} className="flex items-center gap-1">
      {STARS.map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={t.stars(n)}
          disabled={disabled}
          onClick={() => onChange(n)}
          className="rounded-sm p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          <Star className={cn("h-6 w-6", n <= value ? "fill-current text-foreground" : "text-muted-foreground/60")} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
};
