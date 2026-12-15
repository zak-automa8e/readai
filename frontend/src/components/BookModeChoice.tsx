import { BookOpen, Headphones } from "lucide-react";
import { RadioGroup, RadioGroupItem } from "./ui/radio-group";
import { Label } from "./ui/label";
import { useT } from "@/i18n";
import type { BookMode } from "@/types/segments";

/** Read or Listen at upload (spec O1); either can be switched later in the reading room. */
export const BookModeChoice = ({ value, onChange }: { value: BookMode; onChange: (mode: BookMode) => void }) => {
  const { dialogs, dir } = useT();
  const t = dialogs.mode;
  const options = [
    { value: "read" as const, label: t.read, detail: t.readDetail, Icon: BookOpen },
    { value: "listen" as const, label: t.listen, detail: t.listenDetail, Icon: Headphones },
  ];
  return (
    <div className="space-y-2">
      <Label>{t.question}</Label>
      <RadioGroup dir={dir} value={value} onValueChange={(next) => onChange(next as BookMode)} className="grid grid-cols-2 gap-2">
        {options.map(({ value: option, label, detail, Icon }) => (
          <Label
            key={option}
            htmlFor={`book-mode-${option}`}
            className={`flex cursor-pointer flex-col gap-1.5 rounded-md border p-3 font-normal transition-colors ${
              value === option ? "border-primary bg-muted/50" : "border-border hover:bg-muted/30"
            }`}
          >
            <span className="flex items-center gap-2 text-sm font-medium text-foreground">
              <RadioGroupItem id={`book-mode-${option}`} value={option} />
              <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              {label}
            </span>
            <span className="text-xs leading-relaxed text-muted-foreground">{detail}</span>
          </Label>
        ))}
      </RadioGroup>
    </div>
  );
};
