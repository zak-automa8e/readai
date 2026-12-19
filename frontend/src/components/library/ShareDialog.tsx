import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2 } from "lucide-react";
import { useBooks, type Book } from "@/contexts/BooksContext";
import { BOOK_CATEGORIES, type BookCategory } from "@/services/sharingService";
import { useT } from "@/i18n";
import { NarratorSelect } from "./NarratorSelect";

interface ShareDialogProps {
  book: Book;
  onClose: () => void;
}

/** The owner's sharing choices: public or private, its category, and the right to share (spec S1-S6). */
export function ShareDialog({ book, onClose }: ShareDialogProps) {
  const { setBookSharing } = useBooks();
  const { dialogs, common, dir } = useT();
  const t = dialogs.share;
  const [isPublic, setIsPublic] = useState(book.visibility === "public");
  const [category, setCategory] = useState<BookCategory | "">(book.category ?? "");
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [narrator, setNarrator] = useState<{ value: string; name: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const alreadyPublic = book.visibility === "public";
  const canSubmit = !saving && (isPublic ? Boolean(category) && rightsConfirmed : alreadyPublic);

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      await setBookSharing(
        book.id,
        isPublic
          ? {
              visibility: "public",
              category: category as BookCategory,
              rightsConfirmed,
              ...(narrator ? { narratorPersonaId: narrator.value } : {}),
            }
          : { visibility: "private" },
        narrator?.name,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.saveFailed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{t.title(book.title)}</DialogTitle>
          <DialogDescription>{t.description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="share-public">{t.public}</Label>
            <Switch id="share-public" checked={isPublic} onCheckedChange={setIsPublic} disabled={saving} />
          </div>

          {isPublic && (
            <>
              <div className="space-y-2">
                <Label htmlFor="share-category">{t.category}</Label>
                <Select dir={dir} value={category} onValueChange={(value) => setCategory(value as BookCategory)} disabled={saving}>
                  <SelectTrigger id="share-category">
                    <SelectValue placeholder={t.chooseCategory} />
                  </SelectTrigger>
                  <SelectContent>
                    {BOOK_CATEGORIES.map((c) => (
                      <SelectItem key={c.value} value={c.value}>{t.categories[c.value] ?? c.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <NarratorSelect
                bookId={book.id}
                value={narrator?.value ?? null}
                onChange={(value, name) => setNarrator({ value, name })}
                disabled={saving}
              />

              <div className="flex items-start gap-3">
                <Checkbox
                  id="share-rights"
                  checked={rightsConfirmed}
                  onCheckedChange={(checked) => setRightsConfirmed(checked === true)}
                  disabled={saving}
                />
                <Label htmlFor="share-rights" className="font-normal leading-snug">
                  {t.rights}
                </Label>
              </div>
            </>
          )}

          {!isPublic && alreadyPublic && (
            <p className="text-sm text-muted-foreground">
              {t.leavesDiscover}
            </p>
          )}

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose} disabled={saving}>{common.cancel}</Button>
            <Button onClick={submit} disabled={!canSubmit}>
              {saving && <Loader2 className="h-4 w-4 me-2 animate-spin" />}
              {isPublic ? t.makePublic : t.makePrivate}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
