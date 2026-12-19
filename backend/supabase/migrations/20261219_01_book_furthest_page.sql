-- Furthest page reached per reader, so library progress never goes backwards when a finished book
-- is re-read or re-listened from the start. last_read_page stays the current position (resume).
-- Additive only.

begin;

alter table public.user_books add column furthest_page int not null default 0 check (furthest_page >= 0);

-- Backfill: the furthest page seen in any reading/listening session, else the saved position
update public.user_books ub
   set furthest_page = greatest(
         coalesce(ub.last_read_page, 0),
         coalesce((select max(s.last_page)
                     from public.reading_time_sessions s
                    where s.user_id = ub.user_id and s.book_id = ub.book_id), 0)
       );

commit;
