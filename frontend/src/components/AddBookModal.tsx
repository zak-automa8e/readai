import { useState, useRef, useCallback } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";
import { Alert, AlertDescription } from "./ui/alert";
import { Badge } from "./ui/badge";
import { 
  Upload, 
  FileText, 
  X, 
  Check, 
  AlertCircle, 
  Loader2,
  RefreshCw,
  Eye,
  Plus,
  ArrowLeft
} from "lucide-react";
import { useBooks, Book } from "@/contexts/BooksContext";
import { useNavigate } from "react-router-dom";
import { readPath } from "@/components/reading-room/hooks/useBookFromUrl";
import { toast } from "@/hooks/use-toast";
import { BookModeChoice } from "./BookModeChoice";
import type { BookMode } from "@/types/segments";
import { num, useT } from "@/i18n";

interface AddBookModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type UploadState = 'idle' | 'fileSelected' | 'uploading' | 'success' | 'error';

interface SelectedFileInfo {
  file: File;
  name: string;
  size: number;
  sizeFormatted: string;
}

interface BookMetadata {
  title: string;
  author: string;
  description: string;
}

export function AddBookModal({ isOpen, onClose }: AddBookModalProps) {
  const { uploadPDF, setCurrentBook } = useBooks();
  const navigate = useNavigate();
  const { dialogs, common, lang, dir } = useT();
  const t = dialogs.add;
  
  // Core state
  const [uploadState, setUploadState] = useState<UploadState>('idle');
  const [selectedFile, setSelectedFile] = useState<SelectedFileInfo | null>(null);
  const [metadata, setMetadata] = useState<BookMetadata>({
    title: '',
    author: '',
    description: ''
  });
  const [mode, setMode] = useState<BookMode>('read');
  const [errorMessage, setErrorMessage] = useState('');
  const [uploadedBook, setUploadedBook] = useState<Book | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Format file size helper
  const formatFileSize = useCallback((bytes: number): string => {
    if (bytes === 0) return `${num(0, lang)} ${t.sizeUnits[0]}`;
    const k = 1024;
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return num(parseFloat((bytes / Math.pow(k, i)).toFixed(2)), lang) + ' ' + t.sizeUnits[i];
  }, [lang, t]);

  // Reset modal state
  const resetModal = useCallback(() => {
    setUploadState('idle');
    setSelectedFile(null);
    setMetadata({ title: '', author: '', description: '' });
    setMode('read');
    setErrorMessage('');
    setUploadedBook(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  // Handle modal close
  const handleClose = useCallback(() => {
    resetModal();
    onClose();
  }, [resetModal, onClose]);

  // Handle file selection
  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (file.type !== 'application/pdf') {
      toast({
        title: t.invalidFile,
        description: t.invalidFileBody,
        variant: "destructive"
      });
      return;
    }

    const fileInfo: SelectedFileInfo = {
      file,
      name: file.name,
      size: file.size,
      sizeFormatted: formatFileSize(file.size)
    };

    setSelectedFile(fileInfo);
    
    // Pre-fill metadata from filename
    const title = file.name.replace(/\.pdf$/i, '').replace(/[_-]/g, ' ');
    setMetadata(prev => ({
      ...prev,
      title: title
    }));
    
    setUploadState('fileSelected');
    setErrorMessage('');
  };

  // Handle different file selection
  const handleChooseDifferentFile = () => {
    setSelectedFile(null);
    setMetadata({ title: '', author: '', description: '' });
    setUploadState('idle');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Handle file upload
  const handleFileUpload = async () => {
    if (!selectedFile) return;

    setUploadState('uploading');
    setErrorMessage('');

    try {
      const book = await uploadPDF(selectedFile.file, {
        title: metadata.title.trim() || selectedFile.name.replace(/\.pdf$/i, ''),
        author: metadata.author.trim() || undefined,
        description: metadata.description.trim() || undefined,
        mode
      });

      setUploadedBook(book);
      setUploadState('success');
    } catch (error) {
      const message = error instanceof Error ? error.message : common.uploadFailed;
      setErrorMessage(message);
      setUploadState('error');
    }
  };

  // Handle view book
  const handleViewBook = () => {
    if (uploadedBook) {
      setCurrentBook(uploadedBook);
      handleClose();
      navigate(readPath(uploadedBook.id));
    }
  };

  // Handle add another book
  const handleAddAnother = () => {
    resetModal();
  };

  // Render different stages
  const renderIdleState = () => (
    <div className="space-y-4" dir={dir}>
      <div className="text-sm text-muted-foreground">
        {t.chooseFile}
      </div>
      <Button
        variant="outline"
        className="relative overflow-hidden w-full h-24 border-dashed"
        size="lg"
        onClick={() => fileInputRef.current?.click()}
      >
        <div className="flex flex-col items-center">
          <Upload className="h-6 w-6 mb-2" />
          <span>{t.selectPdf}</span>
        </div>
      </Button>
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf"
        onChange={handleFileSelect}
        className="hidden"
      />
    </div>
  );

  const renderFileSelectedState = () => (
    <div className="space-y-6">
      {/* Selected file info */}
      <div className="border rounded-lg p-4 bg-muted/50">
        <div className="flex items-start gap-3">
          <FileText className="h-5 w-5 text-muted-foreground flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-medium text-sm truncate flex-1 min-w-0">{selectedFile?.name}</h4>
              <Badge variant="secondary" className="text-xs flex-shrink-0">
                {selectedFile?.sizeFormatted}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-1">{t.pdfDocument}</p>
          </div>
        </div>
      </div>

      {/* Metadata form */}
      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="title">{t.titleLabel}</Label>
          <Input
            id="title"
            value={metadata.title}
            onChange={(e) => setMetadata(prev => ({ ...prev, title: e.target.value }))}
            placeholder={t.titlePlaceholder}
            className="w-full min-w-0"
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="author">{t.authorLabel}</Label>
          <Input
            id="author"
            value={metadata.author}
            onChange={(e) => setMetadata(prev => ({ ...prev, author: e.target.value }))}
            placeholder={t.authorPlaceholder}
            className="w-full min-w-0"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="description">{t.descLabel}</Label>
          <Textarea
            id="description"
            value={metadata.description}
            onChange={(e) => setMetadata(prev => ({ ...prev, description: e.target.value }))}
            placeholder={t.descPlaceholder}
            className="w-full min-w-0 resize-none"
            rows={3}
          />
        </div>

        <BookModeChoice value={mode} onChange={setMode} />
      </div>

      {/* Action buttons */}
      <div className="flex justify-between">
        <Button
          variant="outline"
          onClick={handleChooseDifferentFile}
          className="gap-2"
        >
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          {t.chooseDifferent}
        </Button>

        <div className="flex gap-2">
          <Button variant="outline" onClick={handleClose}>
            {common.cancel}
          </Button>
          <Button 
            onClick={handleFileUpload}
            disabled={!metadata.title.trim()}
            className="gap-2"
          >
            <Upload className="h-4 w-4" />
            {t.uploadBook}
          </Button>
        </div>
      </div>
    </div>
  );

  const renderUploadingState = () => (
    <div className="text-center py-8 space-y-4">
      <Loader2 className="h-8 w-8 text-muted-foreground animate-spin mx-auto" />
      <div>
        <h3 className="font-medium text-lg">{t.uploading}</h3>
        <p className="text-muted-foreground text-sm">
          {t.waitFile}
        </p>
      </div>
      <div className="text-xs text-muted-foreground">
        {t.slowNote}
      </div>
    </div>
  );

  const renderSuccessState = () => (
    <div className="text-center py-6 space-y-6">
      <Check className="h-8 w-8 text-primary mx-auto" />
      
      <div>
        <h3 className="font-medium text-lg">{t.successTitle}</h3>
        <p className="text-muted-foreground text-sm">
          {t.successBody}
        </p>
      </div>

      {uploadedBook && (
        <div className="border rounded-lg p-4 bg-muted/50 text-start">
          <div className="flex items-start gap-3">
            <FileText className="h-5 w-5 text-muted-foreground flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <h4 className="font-medium text-sm truncate">{uploadedBook.title}</h4>
              {uploadedBook.author && (
                <p className="text-xs text-muted-foreground truncate">{t.by(uploadedBook.author)}</p>
              )}
              <p className="text-xs text-muted-foreground mt-1">
                {t.addedOn(new Date(uploadedBook.uploadDate).toLocaleDateString(common.dateLocale))}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2">
        {uploadedBook && (
          <Button onClick={handleViewBook} className="gap-2">
            <Eye className="h-4 w-4" />
            {t.readNow}
          </Button>
        )}
        
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleAddAnother} className="gap-2 flex-1">
            <Plus className="h-4 w-4" />
            {t.addAnother}
          </Button>
          <Button variant="outline" onClick={handleClose} className="flex-1">
            {common.close}
          </Button>
        </div>
      </div>
    </div>
  );

  const renderErrorState = () => (
    <div className="text-center py-6 space-y-6">
      <AlertCircle className="h-8 w-8 text-destructive mx-auto" />
      
      <div>
        <h3 className="font-medium text-lg">{t.failedTitle}</h3>
        <p className="text-muted-foreground text-sm">
          {t.failedBody}
        </p>
      </div>

      {errorMessage && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-col gap-2">
        <Button 
          onClick={() => {
            setUploadState(selectedFile ? 'fileSelected' : 'idle');
            setErrorMessage('');
          }}
          className="gap-2"
        >
          <RefreshCw className="h-4 w-4" />
          {t.tryAgain}
        </Button>
        
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setUploadState('idle')} className="flex-1">
            {t.chooseDifferent}
          </Button>
          <Button variant="outline" onClick={handleClose} className="flex-1">
            {common.cancel}
          </Button>
        </div>
      </div>
    </div>
  );

  const getModalTitle = () => t.titles[uploadState] ?? t.titles.idle;

  const getModalContent = () => {
    switch (uploadState) {
      case 'idle':
        return renderIdleState();
      case 'fileSelected':
        return renderFileSelectedState();
      case 'uploading':
        return renderUploadingState();
      case 'success':
        return renderSuccessState();
      case 'error':
        return renderErrorState();
      default:
        return renderIdleState();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) handleClose(); }}>
      <DialogContent className="sm:max-w-md max-w-[95vw] w-full">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            {getModalTitle()}
          </DialogTitle>
        </DialogHeader>
        
        <div className="min-w-0">
          {getModalContent()}
        </div>
      </DialogContent>
    </Dialog>
  );
}
