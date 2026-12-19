import { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import apiService from '@/services/apiService';
import { toast } from '@/hooks/use-toast';
import { listeningService } from '@/services/listeningService';
import { sharingService, type BookCategory, type SharingUpdate } from '@/services/sharingService';
import type { BookMode } from '@/types/segments';
import { toLibraryBook } from './libraryBook';
import { currentCopy } from '@/i18n';

// BooksProvider sits above UIProvider, so toasts read the language off <html lang>
const copy = () => currentCopy().common;

export type BookUnavailable = 'private' | 'deleted';

export interface Book {
  id: string;
  title: string;
  author?: string;
  description?: string;
  uploadDate: Date;
  pdfData?: Uint8Array; // For local processing only
  pdf_url?: string; // The uploader's link for books added from a URL; uploads open through GET /books/:id/pdf
  pdf_source?: 'upload' | 'url';
  /** The book has a PDF (uploaded or linked). */
  has_pdf?: boolean;
  /** This reader uploaded the book: only the owner downloads, edits or shares it. */
  is_owner?: boolean;
  /** The sharer's display name on a book another reader owns. */
  shared_by?: string;
  /** Why a book another reader owns is greyed: the uploader made it private or deleted it. */
  unavailable?: BookUnavailable | null;
  visibility?: 'private' | 'public';
  category?: BookCategory;
  /** Display name of the voice the book plays in for readers; null = no book voice. */
  narrator_name?: string | null;
  coverUrl?: string;
  defaultCover?: string;
  thumbnail_url?: string;
  total_pages?: number;
  processing_status?: 'pending' | 'processing' | 'completed' | 'failed';
  last_read_page?: number;
  /** The furthest page this reader has reached (user_books.furthest_page). */
  furthest_page?: number;
  reading_progress?: number;
  total_reading_time_minutes?: number;
  /** When this reader last saved a position in the book (user_books.last_read_at). */
  last_read_at?: string;
  created_at?: string;
  updated_at?: string;
  /** This reader's Read/Listen choice, else the book's. */
  mode?: BookMode;
}

type UploadMetadata = { title: string; author?: string; description?: string; mode?: BookMode };

interface BooksContextType {
  currentBook: Book | null;
  setCurrentBook: (book: Book | null) => void;
  books: Book[];
  loading: boolean;
  /** True once the library has been fetched for the signed-in user (empty or not). */
  libraryLoaded: boolean;
  error: string | null;
  addBook: (bookData: Omit<Book, 'id' | 'uploadDate'>) => Promise<string>;
  removeBook: (id: string) => Promise<void>;
  updateBook: (id: string, updates: Partial<Omit<Book, 'id' | 'uploadDate'>>) => Promise<void>;
  getBookById: (id: string) => Book | undefined;
  uploadPDF: (file: File, metadata: UploadMetadata) => Promise<Book>;
  /** Switches Read/Listen for this reader on the server, then in the library and the open book. */
  setBookMode: (id: string, mode: BookMode) => Promise<void>;
  /** Owner only: makes the book public or private on the server, then in the library. Rejects with the server's message. */
  setBookSharing: (id: string, update: SharingUpdate, narratorName?: string) => Promise<void>;
  refreshLibrary: () => Promise<void>;
}

const BooksContext = createContext<BooksContextType | undefined>(undefined);

export function BooksProvider({ children }: { children: React.ReactNode }) {
  const [books, setBooks] = useState<Book[]>([]);
  const [currentBook, setCurrentBook] = useState<Book | null>(null);
  const [loading, setLoading] = useState(false);
  const [libraryLoaded, setLibraryLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { user, session } = useAuth();

  // Load user's library when authenticated
  useEffect(() => {
    if (user && session) {
      refreshLibrary();
    } else {
      // Clear books when user logs out
      setBooks([]);
      setCurrentBook(null);
      setLibraryLoaded(false);
    }
  }, [user, session]);

  const refreshLibrary = async () => {
    if (!user || !session) return;

    setLoading(true);
    setError(null);
    try {
  const response = await apiService.getUserLibrary();
      
      if (response.success && response.books) {
        // Transform backend book data to match our interface
        const transformedBooks: Book[] = response.books
          .filter((userBook: any) => userBook && userBook.books) // Filter out invalid entries
          .map((userBook: any) => toLibraryBook(userBook, user.id));
        setBooks(transformedBooks);
        
      } else {
        setBooks([]);
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : copy().loadFailed;
      setError(errorMessage);
      toast({
        title: copy().error,
        description: errorMessage,
        variant: "destructive"
      });
    } finally {
      setLoading(false);
      setLibraryLoaded(true);
    }
  };

  const generateBookThumbnail = async (book: Book): Promise<string | undefined> => {
    if (book.thumbnail_url || book.coverUrl || book.defaultCover) {
      return book.thumbnail_url || book.coverUrl || book.defaultCover;
    }

    if (!book.has_pdf) {
      return undefined;
    }

    try {
  // SIMPLE APPROACH: Create a basic thumbnail with canvas
      // Create a simple canvas with book title as thumbnail
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      
      if (!ctx) {
        throw new Error('Could not get canvas context');
      }
      
      canvas.width = 200;
      canvas.height = 300;
      
      // Narwi palette (brand/tokens): paper background, hairline border
      ctx.fillStyle = '#F7F5EF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Add border
      ctx.strokeStyle = '#E2E0D8';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);

      // PDF label on lapis
      ctx.fillStyle = '#1E3A8A';
      ctx.fillRect(20, 20, 160, 40);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 16px "Readex Pro", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PDF', 100, 45);

      // Add book title
      ctx.fillStyle = '#161A2B';
      ctx.font = '14px "Readex Pro", Arial, sans-serif';
      ctx.textAlign = 'center';
      
      // Word wrap the title
      const words = book.title.split(' ');
      let line = '';
      let y = 100;
      
      for (let n = 0; n < words.length; n++) {
        const testLine = line + words[n] + ' ';
        const metrics = ctx.measureText(testLine);
        const testWidth = metrics.width;
        
        if (testWidth > 160 && n > 0) {
          ctx.fillText(line.trim(), 100, y);
          line = words[n] + ' ';
          y += 20;
          if (y > 250) break; // Don't overflow
        } else {
          line = testLine;
        }
      }
      ctx.fillText(line.trim(), 100, y);
      
      const thumbnailUrl = canvas.toDataURL('image/png');
      if (thumbnailUrl && thumbnailUrl !== '/placeholder.svg') {
        // Update the book in our local state with the generated thumbnail
        setBooks(prevBooks => {
          const updatedBooks = prevBooks.map(b => 
            b.id === book.id 
              ? { ...b, defaultCover: thumbnailUrl }
              : b
          );
          return updatedBooks;
        });
        
        return thumbnailUrl;
      } else {
        return undefined;
      }
    } catch (error) {
  // Silent fail; no console spam
    }
    
    return undefined;
  };

  // Generate thumbnails for books without covers
  useEffect(() => {
    if (books.length > 0) {
      books.forEach((book) => {
        if (!book.thumbnail_url && !book.coverUrl && !book.defaultCover && book.has_pdf) {
          generateBookThumbnail(book).catch(() => {});
        }
      });
    }
  }, [books.length]);

  const addBook = async (bookData: Omit<Book, 'id' | 'uploadDate'>): Promise<string> => {
    if (!user || !session) {
      throw new Error('User must be authenticated to add books');
    }

    try {
      setLoading(true);
      
      // Create book in backend
      const response = await apiService.createBook({
        title: bookData.title,
        author: bookData.author,
        description: bookData.description,
        pdf_url: bookData.pdf_url,
        pdf_source: bookData.pdf_source || 'upload',
        thumbnail_url: bookData.thumbnail_url,
        total_pages: bookData.total_pages,
        mode: bookData.mode
      });

      if (response.success) {
        // Transform and add to local state
        const newBook: Book = {
          id: response.book.id,
          title: response.book.title,
          author: response.book.author,
          description: response.book.description,
          uploadDate: new Date(response.book.created_at),
          pdf_url: response.book.pdf_url,
          pdf_source: response.book.pdf_source,
          has_pdf: Boolean(response.book.pdf_path || response.book.pdf_url),
          is_owner: true,
          visibility: 'private',
          thumbnail_url: response.book.thumbnail_url,
          total_pages: response.book.total_pages,
          processing_status: response.book.processing_status,
          created_at: response.book.created_at,
          updated_at: response.book.updated_at,
          mode: response.book.mode,
          // Include local data if provided
          pdfData: bookData.pdfData,
          defaultCover: bookData.defaultCover,
        };

        setBooks(prevBooks => [...prevBooks, newBook]);
        
        toast({
          title: copy().success,
          description: copy().bookAdded,
        });

        // Background refresh: poll for thumbnail_url update up to ~30s
        try {
          const start = Date.now();
          const poll = async () => {
            // Stop after 30s
            if (Date.now() - start > 30000) return;
            await refreshLibrary();
            const updated = (prevId: string) => {
              const b = books.find(x => x.id === prevId);
              return b?.thumbnail_url;
            };
            if (!updated(newBook.id)) {
              await new Promise(r => setTimeout(r, 2000));
              await poll();
            }
          };
          // Fire and forget
          poll().catch(() => {});
        } catch {}

        return newBook.id;
      } else {
        throw new Error(copy().createFailed);
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : copy().addFailed;
      setError(errorMessage);
      toast({
        title: copy().error,
        description: errorMessage,
        variant: "destructive"
      });
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const uploadPDF = async (file: File, metadata: UploadMetadata): Promise<Book> => {
    if (!user || !session) {
      throw new Error('User must be authenticated to upload PDFs');
    }

    try {
      setLoading(true);
      
      const response = await apiService.uploadPDF(file, metadata);

      if (response.success) {
        const newBook: Book = {
          id: response.book.id,
          title: response.book.title,
          author: response.book.author,
          description: response.book.description,
          uploadDate: new Date(response.book.created_at),
          pdf_url: response.book.pdf_url,
          pdf_source: response.book.pdf_source,
          has_pdf: Boolean(response.book.pdf_path || response.book.pdf_url),
          is_owner: true,
          visibility: 'private',
          thumbnail_url: response.book.thumbnail_url,
          total_pages: response.book.total_pages,
          processing_status: response.book.processing_status,
          created_at: response.book.created_at,
          updated_at: response.book.updated_at,
          mode: response.book.mode,
        };

        setBooks(prevBooks => [...prevBooks, newBook]);

        toast({
          title: copy().success,
          description: copy().pdfUploaded,
        });

        // Background refresh: poll for thumbnail_url update up to ~30s
        try {
          const start = Date.now();
          const poll = async () => {
            if (Date.now() - start > 30000) return;
            await refreshLibrary();
            const updated = (prevId: string) => {
              const b = books.find(x => x.id === prevId);
              return b?.thumbnail_url;
            };
            if (!updated(newBook.id)) {
              await new Promise(r => setTimeout(r, 2000));
              await poll();
            }
          };
          poll().catch(() => {});
        } catch {}

        return newBook;
      } else {
        throw new Error(copy().uploadFailed);
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : copy().uploadFailed;
      setError(errorMessage);
      toast({
        title: copy().error,
        description: errorMessage,
        variant: "destructive"
      });
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const removeBook = async (id: string): Promise<void> => {
    if (!user || !session) {
      throw new Error('User must be authenticated to remove books');
    }
    setLoading(true);
    try {
      const response = await apiService.deleteBook(id);
      setBooks(prevBooks => prevBooks.filter(book => book.id !== id));
      if (currentBook?.id === id) {
        setCurrentBook(null);
      }
      toast({
        title: copy().success,
        description: response.fullyDeleted || response.tombstoned
          ? copy().bookDeleted
          : copy().bookRemoved,
      });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : copy().removeFailed;
      setError(errorMessage);
      toast({
        title: copy().error,
        description: errorMessage,
        variant: "destructive"
      });
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const updateBook = async (
    id: string,
    updates: Partial<Omit<Book, 'id' | 'uploadDate'>> & { coverFile?: File }
  ): Promise<void> => {
    if (!user || !session) {
      throw new Error('User must be authenticated to update books');
    }
    setLoading(true);
    try {
      const response = await apiService.updateBook(id, updates);
      if (response.success && response.book) {
        setBooks(prevBooks => prevBooks.map(book =>
          book.id === id ? { ...book, ...response.book } : book
        ));
        if (currentBook?.id === id) {
          setCurrentBook({ ...currentBook, ...response.book });
        }
        toast({
          title: copy().success,
          description: copy().bookUpdated,
        });
      } else {
        throw new Error(copy().updateFailed);
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : copy().updateFailed;
      setError(errorMessage);
      toast({
        title: copy().error,
        description: errorMessage,
        variant: "destructive"
      });
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const getBookById = (id: string) => {
    return books.find(book => book.id === id);
  };

  const setBookSharing = async (id: string, update: SharingUpdate, narratorName?: string): Promise<void> => {
    const { visibility, category } = await sharingService.setSharing(id, update);
    const shared = {
      visibility,
      category: category ?? undefined,
      ...(update.narratorPersonaId && narratorName !== undefined ? { narrator_name: narratorName } : {}),
    };
    setBooks(prevBooks => prevBooks.map(book => (book.id === id ? { ...book, ...shared } : book)));
    setCurrentBook(prev => (prev?.id === id ? { ...prev, ...shared } : prev));
  };

  const setBookMode = async (id: string, mode: BookMode): Promise<void> => {
    await listeningService.setMode(id, mode);
    setBooks(prevBooks => prevBooks.map(book => (book.id === id ? { ...book, mode } : book)));
    setCurrentBook(prev => (prev?.id === id ? { ...prev, mode } : prev));
  };

  return (
    <BooksContext.Provider value={{
      currentBook,
      setCurrentBook,
      books,
      loading,
      libraryLoaded,
      error,
      addBook,
      removeBook,
      updateBook,
      getBookById,
      uploadPDF,
      setBookMode,
      setBookSharing,
      refreshLibrary,
    }}>
      {children}
    </BooksContext.Provider>
  );
}

export const useBooks = () => {
  const context = useContext(BooksContext);
  if (!context) throw new Error('useBooks must be used within BooksProvider');
  return context;
};
