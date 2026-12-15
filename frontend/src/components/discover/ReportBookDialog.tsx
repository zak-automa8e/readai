import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { toast } from "@/hooks/use-toast";
import { useT } from "@/i18n";
import { ListeningApiError } from "@/services/listeningService";
import { discoverService, REPORT_NOTE_MAX_LENGTH, type ReportReason } from "@/services/discoverService";

const REASONS: ReportReason[] = ["copyright", "inappropriate", "broken", "other"];

interface ReportBookDialogProps {
  bookId: string;
  title: string;
  onClose: () => void;
}

/** Tell us what is wrong with a shared book: one reason and an optional note. */
export function ReportBookDialog({ bookId, title, onClose }: ReportBookDialogProps) {
  const { dir, common, discover: t } = useT();
  const [reason, setReason] = useState<ReportReason | "">("");
  const [note, setNote] = useState("");

  const submit = useMutation({
    mutationFn: () => discoverService.reportBook(bookId, { reason: reason as ReportReason, note }),
    onSuccess: () => {
      toast({ title: t.reportSent, description: t.reportThanks });
      onClose();
    },
  });

  const errorMessage = submit.error instanceof ListeningApiError ? submit.error.message : t.reportFailed;

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{t.reportTitle[0]}<bdi>{title}</bdi>{t.reportTitle[1]}</DialogTitle>
          <DialogDescription>{t.reportQuestion}</DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <RadioGroup dir={dir} value={reason} onValueChange={(next) => setReason(next as ReportReason)} aria-label={t.reason} disabled={submit.isPending}>
            {REASONS.map((value) => (
              <div key={value} className="flex items-center gap-3">
                <RadioGroupItem id={`report-${value}`} value={value} />
                <Label htmlFor={`report-${value}`} className="font-normal">{t.reasons[value]}</Label>
              </div>
            ))}
          </RadioGroup>

          <div className="space-y-1.5">
            <Label htmlFor="report-note" className="text-xs font-normal text-muted-foreground">{t.note}</Label>
            <Textarea
              id="report-note"
              value={note}
              maxLength={REPORT_NOTE_MAX_LENGTH}
              disabled={submit.isPending}
              onChange={(e) => setNote(e.target.value)}
            />
            <p className="text-xs text-muted-foreground text-end"><bdi>{t.counter(note.length, REPORT_NOTE_MAX_LENGTH)}</bdi></p>
          </div>

          {submit.isError && (
            <Alert variant="destructive">
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose} disabled={submit.isPending}>{common.cancel}</Button>
            <Button onClick={() => submit.mutate()} disabled={!reason || submit.isPending}>
              {submit.isPending && <Loader2 className="h-4 w-4 me-2 animate-spin" aria-hidden="true" />}
              {t.submit}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
