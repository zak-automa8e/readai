import { useUI } from "../contexts/UIContext";
import { useBooks } from "../contexts/BooksContext";
import { useNavigate } from "react-router-dom";
import { Button } from "./ui/button";
import { ChevronLeft } from "lucide-react";
import { useT } from "@/i18n";

export const SimpleReadingArea = () => {
  const { currentBook } = useBooks();
  const navigate = useNavigate();
  const { reader: { assistant: { simple: t } } } = useT();

  if (!currentBook?.pdf_url) {
    return (
      <div className="flex flex-col h-full">
        <div className="flex items-center p-4 border-b">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/library')}
            className="me-4"
          >
            <ChevronLeft className="h-4 w-4 me-1 rtl:rotate-180" />
            {t.back}
          </Button>
          <h1 className="text-lg font-semibold">{t.noPdf}</h1>
        </div>
        <div className="flex-1 flex items-center justify-center">
          <p className="text-muted-foreground">{t.selectBook}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center p-4 border-b bg-background">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/library')}
          className="me-4"
        >
          <ChevronLeft className="h-4 w-4 me-1 rtl:rotate-180" />
          {t.back}
        </Button>
        <div className="flex-1">
          <h1 className="text-lg font-semibold">{currentBook.title}</h1>
          {currentBook.author && (
            <p className="text-sm text-muted-foreground">{currentBook.author}</p>
          )}
        </div>
      </div>

      {/* PDF Viewer using browser's native viewer */}
      <div className="flex-1 p-4">
        <iframe
          src={currentBook.pdf_url}
          width="100%"
          height="100%"
          style={{ border: 'none', borderRadius: '8px' }}
          title={t.viewer(currentBook.title)}
          loading="lazy"
        >
          {/* Fallback for browsers that don't support iframe */}
          <object
            data={currentBook.pdf_url}
            type="application/pdf"
            width="100%"
            height="100%"
            className="rounded-lg"
          >
            <div className="flex flex-col items-center justify-center h-full space-y-4">
              <p>{t.unsupported}</p>
              <Button asChild>
                <a 
                  href={currentBook.pdf_url} 
                  target="_blank" 
                  rel="noopener noreferrer"
                >
                  {t.openTab}
                </a>
              </Button>
            </div>
          </object>
        </iframe>
      </div>
    </div>
  );
};
