-- A shared book plays in its sharer's voice (spec 2026-12-16-book-narrator-voice).
-- narrator_voice is the frozen {model, base_voice, instructions} snapshot, copied at share time. It holds the
-- persona's prompt, so the backend never returns it; clients only get narrator_name.

begin;

alter table public.books
  add column narrator_voice jsonb,
  add column narrator_name text;

-- Ready clips per voice for one book: the book's segment texts (any live extraction of its PDF)
-- matched to segment_audio on text_sha256, grouped by voice.
create function public.book_voice_clips(p_book uuid)
returns table (voice_hash text, voice_snapshot jsonb, clips bigint, seconds numeric)
language sql
stable
security definer
set search_path = public
as $$
  with texts as (
    select distinct s.text_sha256
      from public.books b
      join public.book_extractions e on e.content_sha256 = b.content_sha256 and e.status <> 'failed'
      join public.segments s on s.extraction_id = e.id and s.status = 'final'
     where b.id = p_book
  )
  select a.voice_snapshot_sha256,
         (array_agg(a.voice_snapshot))[1],
         count(*),
         coalesce(sum(a.duration_seconds), 0)
    from texts t
    join public.segment_audio a on a.text_sha256 = t.text_sha256 and a.status = 'ready'
   group by a.voice_snapshot_sha256;
$$;

revoke all on function public.book_voice_clips(uuid) from public, anon, authenticated;
grant execute on function public.book_voice_clips(uuid) to service_role;

commit;
