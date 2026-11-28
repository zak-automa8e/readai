-- Book sharing epic story 1 (spec specs/2026-11-02-book-sharing-discover.md §3): category, sharing
-- timestamps and reports. Additive only.

alter table public.books
  add column category text
    check (category in ('fiction', 'non_fiction', 'religion', 'history', 'science', 'self_help', 'children', 'education', 'other')),
  add column shared_at timestamptz,
  add column rights_confirmed_at timestamptz;

create index books_public_shared_idx on public.books (shared_at desc) where visibility = 'public';

create table public.book_reports (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books (id) on delete cascade,
  reporter_id uuid not null references auth.users (id) on delete cascade,
  reason text not null check (reason in ('copyright', 'inappropriate', 'broken', 'other')),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (book_id, reporter_id)
);

alter table public.book_reports enable row level security;
