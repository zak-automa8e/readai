import { useState, useRef, useEffect } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Book } from "@/contexts/BooksContext";
import { X, Upload } from "lucide-react";
import { useT } from "@/i18n";

interface EditBookModalProps {
  book: Book;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updates: Partial<Book> & { coverFile?: File }) => void | Promise<void>;
}

export function EditBookModal({ book, isOpen, onClose, onSave }: EditBookModalProps) {
  const { dialogs, common } = useT();
  const t = dialogs.edit;
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author || "");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Reset local form state when the selected book or dialog open state changes
  useEffect(() => {
    if (isOpen) {
      setTitle(book.title);
      setAuthor(book.author || "");
      setPreviewUrl(null);
      setCoverFile(null);
    }
  }, [book, isOpen]);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setCoverFile(file);
      const imageUrl = URL.createObjectURL(file);
      setPreviewUrl(imageUrl);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSave({
      title,
      author: author || undefined,
      coverFile: coverFile || undefined,
    });
    onClose();
  };

  const handleCancel = () => {
    setTitle(book.title);
    setAuthor(book.author || "");
    setPreviewUrl(null);
    setCoverFile(null);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
            <Label htmlFor="title">{t.titleLabel}</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t.titlePlaceholder}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="author">{t.authorLabel}</Label>
            <Input
              id="author"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder={t.authorPlaceholder}
            />
          </div>

          <div className="space-y-2">
            <Label>{t.cover}</Label>
      <div className="flex items-center gap-4">
              <div className="relative aspect-[3/4] w-32 bg-muted rounded-lg overflow-hidden">
        {(previewUrl || book.thumbnail_url || book.coverUrl || book.defaultCover) ? (
                  <>
                    <img
            src={previewUrl || book.thumbnail_url || book.coverUrl || book.defaultCover}
                      alt={t.coverAlt}
                      className="w-full h-full object-cover"
                    />
                    {previewUrl && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute top-1 end-1 h-6 w-6 bg-background/80 hover:bg-background"
                        onClick={() => setPreviewUrl(null)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </>
                ) : (
                  <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
                    {t.noCover}
                  </div>
                )}
              </div>
              
              <div className="flex-1">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-4 w-4 me-2" />
                  {t.uploadCover}
                </Button>
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <p className="text-xs text-muted-foreground mt-2">
                  {t.coverHelp}
                </p>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={handleCancel}>
              {common.cancel}
            </Button>
            <Button type="submit">{t.save}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
