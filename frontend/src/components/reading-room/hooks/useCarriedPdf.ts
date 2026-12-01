import { useCallback, useEffect, useRef } from "react";
import { pdfjs } from "react-pdf";
import type { Book } from "@/contexts/BooksContext";
import { listeningService } from "@/services/listeningService";
import type { PdfDocument } from "../ReadingRoomContext";
import { PDF_OPTIONS } from "./usePdfDocument";

const openBookPdf = async (book: Book): Promise<PdfDocument> => {
  if (book.has_pdf) {
    const { url } = await listeningService.getPdfLink(book.id);
    return pdfjs.getDocument({ url, ...PDF_OPTIONS }).promise;
  }
  if (book.pdfData) return pdfjs.getDocument({ data: book.pdfData.slice() }).promise;
  throw new Error("This book has no PDF");
};

/**
 * The page player's PDF while the reader is closed (mini player). The reader's own document goes
 * with its canvas, so the room opens one of its own on first use and drops it when the reader
 * takes over again or the book changes.
 */
export const useCarriedPdf = (book: Book | null, onReader: boolean) => {
  const opened = useRef<Promise<PdfDocument> | null>(null);
  const bookRef = useRef(book);
  bookRef.current = book;

  useEffect(
    () => () => {
      opened.current?.then((doc) => doc.destroy()).catch(() => {});
      opened.current = null;
    },
    [book?.id, onReader]
  );

  return useCallback((): Promise<PdfDocument> => {
    if (!bookRef.current) return Promise.reject(new Error("No book is open"));
    if (!opened.current) {
      opened.current = openBookPdf(bookRef.current);
      opened.current.catch(() => {
        opened.current = null;
      });
    }
    return opened.current;
  }, []);
};
