-- Reading-time tracking (specs/2026-12-01-reading-time-tracking.md): one row per reading or listening session,
-- grown by heartbeats from the reader. Additive only.

create table public.reading_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  book_id uuid not null references public.books (id) on delete cascade,
  mode text not null check (mode in ('read', 'listen')),
  started_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  active_seconds int not null default 0 check (active_seconds >= 0),
  first_page int,
  last_page int
);

create index reading_sessions_user_started_idx on public.reading_sessions (user_id, started_at desc);

alter table public.reading_sessions enable row level security;
