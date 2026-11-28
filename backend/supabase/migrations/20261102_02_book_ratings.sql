-- Book sharing epic story 4 (spec §3, S4): one rating (1-5) and optional review per reader per book.
-- Additive only.

create table public.book_ratings (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  review text check (review is null or char_length(review) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (book_id, user_id)
);

create index book_ratings_book_idx on public.book_ratings (book_id, updated_at desc);

alter table public.book_ratings enable row level security;

-- Discover cards and the "Top rated" sort
create view public.book_rating_stats
with (security_invoker = true) as
select book_id,
       round(avg(rating)::numeric, 2) as rating_avg,
       count(*)::int as rating_count
  from public.book_ratings
 group by book_id;

revoke all on public.book_rating_stats from anon, authenticated;
