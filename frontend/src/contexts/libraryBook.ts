import type { Book, BookUnavailable } from './BooksContext';
import { currentCopy } from '@/i18n';

/** What the card and the reader tell a reader whose book the uploader made private or deleted. */
export const unavailableMessage = (kind: BookUnavailable): string => currentCopy().reader.view.toasts.unavailable[kind];

/** One row of GET /books/library (a user_books row with its nested book) as a Book. */
export function toLibraryBook(userBook: any, userId: string): Book {
  return {
    id: userBook.books.id, // Use the actual book ID from nested books object
    title: userBook.books.title ?? 'Untitled',
    author: userBook.books.author ?? undefined,
    description: userBook.books.description ?? undefined,
    uploadDate: new Date(userBook.books.created_at || Date.now()),
    pdf_url: userBook.books.pdf_url || undefined,
    pdf_source: userBook.books.pdf_source || 'upload',
    has_pdf: Boolean(userBook.books.pdf_path || userBook.books.pdf_url),
    is_owner: userBook.isOwner ?? userBook.books.user_id === userId,
    shared_by: userBook.sharedBy || undefined,
    unavailable: userBook.unavailable || null,
    visibility: userBook.books.visibility || 'private',
    category: userBook.books.category || undefined,
    narrator_name: userBook.books.narrator_name ?? null,
    thumbnail_url: userBook.books.thumbnail_url || undefined,
    total_pages: userBook.books.total_pages || undefined,
    processing_status: userBook.books.processing_status || 'pending',
    last_read_page: userBook.last_read_page || 0,
    furthest_page: userBook.furthest_page || 0,
    reading_progress: userBook.reading_progress || 0,
    total_reading_time_minutes: userBook.total_reading_time_minutes || 0,
    last_read_at: userBook.last_read_at || undefined,
    created_at: userBook.books.created_at || undefined,
    updated_at: userBook.books.updated_at || undefined,
    mode: userBook.mode || userBook.books.mode || 'read',
  };
}
