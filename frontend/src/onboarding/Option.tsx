import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

interface OptionProps {
  on: boolean;
  icon: React.ReactNode;
  title: React.ReactNode;
  sub: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}

/** A choice row: icon, title, one line under it, and a tick when picked. */
export const Option = ({ on, icon, title, sub, onClick, disabled }: OptionProps) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-pressed={on}
    className={cn(
      "flex w-full items-center gap-3 rounded-lg border bg-card px-3.5 py-3 text-start hover:bg-muted disabled:opacity-60",
      on ? "border-primary ring-1 ring-primary" : "border-border",
    )}
  >
    <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-muted text-primary">{icon}</span>
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="font-medium">{title}</span>
      <span className="text-[12.5px] text-muted-foreground">{sub}</span>
    </span>
    <Check className={cn("h-4 w-4 text-primary", !on && "invisible")} />
  </button>
);
