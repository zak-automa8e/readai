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

interface ShareDialogProps {
  book: Book;
  onClose: () => void;
}

/** The owner's sharing choices: public or private, its category, and the right to share (spec S1-S6). */
export function ShareDialog({ book, onClose }: ShareDialogProps) {
  const { setBookSharing } = useBooks();
  const [isPublic, setIsPublic] = useState(book.visibility === "public");
  const [category, setCategory] = useState<BookCategory | "">(book.category ?? "");
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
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
        isPublic ? { visibility: "public", category: category as BookCategory, rightsConfirmed } : { visibility: "private" },
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sharing could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Share "{book.title}"</DialogTitle>
          <DialogDescription>
            A public book appears on Discover and any reader can add it to their library.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="share-public">Public</Label>
            <Switch id="share-public" checked={isPublic} onCheckedChange={setIsPublic} disabled={saving} />
          </div>

          {isPublic && (
            <>
              <div className="space-y-2">
                <Label htmlFor="share-category">Category</Label>
                <Select value={category} onValueChange={(value) => setCategory(value as BookCategory)} disabled={saving}>
                  <SelectTrigger id="share-category">
                    <SelectValue placeholder="Choose a category" />
                  </SelectTrigger>
                  <SelectContent>
                    {BOOK_CATEGORIES.map((c) => (
                      <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-start gap-3">
                <Checkbox
                  id="share-rights"
                  checked={rightsConfirmed}
                  onCheckedChange={(checked) => setRightsConfirmed(checked === true)}
                  disabled={saving}
                />
                <Label htmlFor="share-rights" className="font-normal leading-snug">
                  I have the right to share this book
                </Label>
              </div>
            </>
          )}

          {!isPublic && alreadyPublic && (
            <p className="text-sm text-muted-foreground">
              Readers who already added this book keep it. It leaves Discover.
            </p>
          )}

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button onClick={submit} disabled={!canSubmit}>
              {saving && <Loader2 className="h-4 w-4 me-2 animate-spin" />}
              {isPublic ? "Make public" : "Make private"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
