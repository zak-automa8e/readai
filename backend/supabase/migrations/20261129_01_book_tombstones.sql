-- Sharing epic story 3b: an owner deleting a book other readers still have leaves a tombstone, so those readers
-- keep a greyed card saying the uploader deleted it. The files go; the row keeps title, author and cover.
-- Additive only.

alter table public.books
  add column deleted_at timestamptz;
