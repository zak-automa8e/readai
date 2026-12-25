import { useState } from "react";
import { BookOpen, Headphones } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import type { BookMode } from "@/types/segments";
import { useReadingRoom } from "./ReadingRoomContext";
import { useT } from "@/i18n";

const OPTIONS: { value: BookMode; Icon: typeof BookOpen }[] = [
  { value: "read", Icon: BookOpen },
  { value: "listen", Icon: Headphones },
];

interface ListenConfirmProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

/** What switching a book to Listen asks first. */
export const ListenConfirm = ({ open, onOpenChange, onConfirm }: ListenConfirmProps) => {
  const { reader: { room: { mode: t } }, common } = useT();

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t.confirmTitle}</AlertDialogTitle>
          <AlertDialogDescription>
            {t.confirmBody}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{common.cancel}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{t.listen}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

/**
 * Read | Listen for this reader (spec O1, O14). Listen asks first, since it starts preparing the
 * book's text; Read switches at once and keeps the audio made so far.
 */
export const ModeSwitch = () => {
  const { mode, switchMode } = useReadingRoom();
  const { reader: { room } } = useT();
  const t = room.mode;
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);

  const apply = async (next: BookMode) => {
    setSaving(true);
    try {
      await switchMode(next);
      if (next === "read") {
        toast({ title: t.switchedTitle, description: t.switchedBody });
      }
    } catch (error) {
      console.warn("Mode switch failed", error);
      toast({ title: t.failedTitle, description: t.failedBody, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const choose = (next: BookMode) => {
    if (next === mode || saving) return;
    if (next === "listen") setConfirming(true);
    else void apply(next);
  };

  return (
    <>
      <div role="radiogroup" aria-label={t.group} className="flex shrink-0 items-center gap-0.5 rounded-md bg-muted p-0.5">
        {OPTIONS.map(({ value, Icon }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={mode === value}
            disabled={saving}
            onClick={() => choose(value)}
            title={value === "read" ? t.readHint : t.listenHint}
            className={`flex h-7 items-center gap-1.5 rounded-sm px-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-60 ${
              mode === value ? "bg-card text-foreground ring-1 ring-border" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{value === "read" ? t.read : t.listen}</span>
          </button>
        ))}
      </div>

      <ListenConfirm open={confirming} onOpenChange={setConfirming} onConfirm={() => void apply("listen")} />
    </>
  );
};
