-- One outline per book content, so chat can send only the pages a question needs.

create table public.book_outlines (
  content_sha256 text primary key,
  book_id uuid not null references public.books (id) on delete cascade,
  page_count int not null check (page_count >= 1),
  sections jsonb not null,
  model text not null,
  cost_usd numeric(10, 6),
  created_at timestamptz not null default now()
);

create index book_outlines_book_idx on public.book_outlines (book_id);

alter table public.book_outlines enable row level security;
