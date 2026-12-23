-- Daily caps on the remaining paid calls: the legacy page routes and chat.
-- Legacy page calls are charged to listen_usage, so they share the daily minutes; those rows have no clip.
-- Run in the Supabase dashboard SQL editor (drops a constraint).

begin;

alter table public.listen_usage drop constraint listen_usage_pkey;
alter table public.listen_usage alter column segment_audio_id drop not null;
alter table public.listen_usage add column id uuid not null default gen_random_uuid() primary key;
create unique index listen_usage_heard_key on public.listen_usage (user_id, segment_audio_id);

create function public.reserve_listen_seconds(p_user uuid, p_book uuid, p_seconds numeric)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'utc')::date;
  v_plan text;
  v_limit int;
  v_used numeric;
  v_id uuid;
begin
  -- Same per-user lock as record_clip_listen.
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));

  select p.id, p.daily_minutes * 60 into v_plan, v_limit
    from public.subscriptions s join public.plans p on p.id = s.plan_id
   where s.user_id = p_user and s.status = 'active' and (s.ends_at is null or s.ends_at > now());
  if not found then
    select id, daily_minutes * 60 into v_plan, v_limit from public.plans where id = 'free';
  end if;

  select coalesce(sum(seconds), 0) into v_used
    from public.listen_usage where user_id = p_user and usage_date = v_today and charged;

  if v_used >= v_limit then
    return jsonb_build_object('allowed', false, 'usedSeconds', v_used, 'limitSeconds', v_limit, 'plan', v_plan);
  end if;

  insert into public.listen_usage (user_id, book_id, seconds, charged, usage_date)
  values (p_user, p_book, p_seconds, true, v_today)
  returning id into v_id;

  return jsonb_build_object('allowed', true, 'id', v_id, 'usedSeconds', v_used + p_seconds, 'limitSeconds', v_limit, 'plan', v_plan);
end;
$$;

revoke all on function public.reserve_listen_seconds(uuid, uuid, numeric) from public, anon, authenticated;
grant execute on function public.reserve_listen_seconds(uuid, uuid, numeric) to service_role;

-- Deleting a book or its clips must not give the day's seconds back. Deleting the account still removes the rows.
alter table public.listen_usage drop constraint listen_usage_book_id_fkey;
alter table public.listen_usage alter column book_id drop not null;
alter table public.listen_usage add constraint listen_usage_book_id_fkey
  foreign key (book_id) references public.books (id) on delete set null;
alter table public.listen_usage drop constraint listen_usage_segment_audio_id_fkey;
alter table public.listen_usage add constraint listen_usage_segment_audio_id_fkey
  foreign key (segment_audio_id) references public.segment_audio (id) on delete set null;

-- Seconds of new clips a user queued, held at queue time and settled to the real length.
-- A hidden ceiling on generation; listening minutes are still charged by record_clip_listen.
-- No foreign key to the book: deleting it must not give the seconds back.
create table public.generation_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  usage_date date not null,                  -- UTC day
  text_sha256 text not null,
  voice_hash text not null,
  book_id uuid not null,
  seconds numeric(8, 2) not null,
  settled boolean not null default false
);

create index generation_usage_user_day_idx on public.generation_usage (user_id, usage_date);
create index generation_usage_clip_idx on public.generation_usage (text_sha256, voice_hash) where not settled;

alter table public.generation_usage enable row level security;

-- Holds seconds for each text, in the order given, while any of today's ceiling is left.
-- Returns the texts that may be generated; a clip already being generated holds nothing more.
create function public.reserve_generation_seconds(p_user uuid, p_book uuid, p_voice text, p_texts text[], p_seconds numeric[], p_multiplier numeric)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'utc')::date;
  v_cap numeric;
  v_used numeric;
  v_granted text[] := '{}';
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));

  select p.daily_minutes * 60 * p_multiplier into v_cap
    from public.subscriptions s join public.plans p on p.id = s.plan_id
   where s.user_id = p_user and s.status = 'active' and (s.ends_at is null or s.ends_at > now());
  if not found then
    select daily_minutes * 60 * p_multiplier into v_cap from public.plans where id = 'free';
  end if;

  select coalesce(sum(seconds), 0) into v_used
    from public.generation_usage where user_id = p_user and usage_date = v_today;

  for i in 1 .. coalesce(array_length(p_texts, 1), 0) loop
    if exists (select 1 from public.generation_usage
                where text_sha256 = p_texts[i] and voice_hash = p_voice and not settled) then
      v_granted := v_granted || p_texts[i];
    elsif v_used < v_cap then
      insert into public.generation_usage (user_id, usage_date, text_sha256, voice_hash, book_id, seconds)
      values (p_user, v_today, p_texts[i], p_voice, p_book, p_seconds[i]);
      v_used := v_used + p_seconds[i];
      v_granted := v_granted || p_texts[i];
    end if;
  end loop;

  return v_granted;
end;
$$;

revoke all on function public.reserve_generation_seconds(uuid, uuid, text, text[], numeric[], numeric) from public, anon, authenticated;
grant execute on function public.reserve_generation_seconds(uuid, uuid, text, text[], numeric[], numeric) to service_role;

-- One row per chat question asked; a question whose model call failed is deleted.
create table public.chat_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  usage_date date not null,                  -- UTC day
  asked_at timestamptz not null default now()
);

create index chat_usage_user_day_idx on public.chat_usage (user_id, usage_date);

alter table public.chat_usage enable row level security;

-- Returns the new row's id, or null when p_limit questions were already asked today.
create function public.record_chat_question(p_user uuid, p_limit int)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'utc')::date;
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));

  if (select count(*) from public.chat_usage where user_id = p_user and usage_date = v_today) >= p_limit then
    return null;
  end if;

  insert into public.chat_usage (user_id, usage_date) values (p_user, v_today) returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.record_chat_question(uuid, int) from public, anon, authenticated;
grant execute on function public.record_chat_question(uuid, int) to service_role;

-- One row per page a user had newly extracted. No foreign key to the extraction:
-- deleting a book must not give the day's pages back.
create table public.extraction_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  usage_date date not null,                  -- UTC day
  extraction_id uuid not null,
  page_number int not null,
  primary key (user_id, usage_date, extraction_id, page_number)
);

alter table public.extraction_usage enable row level security;

-- Takes as many of p_pages as today's limit allows; returns the pages that may be extracted.
create function public.reserve_extraction_pages(p_user uuid, p_extraction uuid, p_pages int[], p_limit int)
returns int[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'utc')::date;
  v_left int;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));

  select p_limit - count(*) into v_left
    from public.extraction_usage where user_id = p_user and usage_date = v_today;

  insert into public.extraction_usage (user_id, usage_date, extraction_id, page_number)
  select p_user, v_today, p_extraction, n
    from unnest(p_pages) as n
   where not exists (select 1 from public.extraction_usage u
                      where u.user_id = p_user and u.usage_date = v_today
                        and u.extraction_id = p_extraction and u.page_number = n)
   order by n
   limit greatest(v_left, 0);

  return array(select page_number from public.extraction_usage
                where user_id = p_user and usage_date = v_today
                  and extraction_id = p_extraction and page_number = any (p_pages)
                order by page_number);
end;
$$;

revoke all on function public.reserve_extraction_pages(uuid, uuid, int[], int) from public, anon, authenticated;
grant execute on function public.reserve_extraction_pages(uuid, uuid, int[], int) to service_role;

-- Voice preview: check and count in one step on the existing persona_preview_limits row.
create function public.reserve_voice_preview(p_user uuid, p_limit int, p_cooldown int)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.persona_preview_limits%rowtype;
  v_wait int;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));

  select * into v_row from public.persona_preview_limits where user_id = p_user;

  if not found then
    insert into public.persona_preview_limits (user_id, preview_count, last_preview_at, reset_at)
    values (p_user, 1, now(), now() + interval '24 hours');
    return jsonb_build_object('allowed', true, 'remaining', p_limit - 1);
  end if;

  if now() > v_row.reset_at then
    update public.persona_preview_limits
       set preview_count = 1, last_preview_at = now(), reset_at = now() + interval '24 hours'
     where user_id = p_user;
    return jsonb_build_object('allowed', true, 'remaining', p_limit - 1);
  end if;

  v_wait := ceil(p_cooldown - extract(epoch from now() - v_row.last_preview_at));
  if v_wait > 0 then
    return jsonb_build_object('allowed', false, 'remaining', p_limit - v_row.preview_count, 'waitSeconds', v_wait);
  end if;

  if v_row.preview_count >= p_limit then
    return jsonb_build_object('allowed', false, 'remaining', 0, 'resetAt', v_row.reset_at);
  end if;

  update public.persona_preview_limits
     set preview_count = preview_count + 1, last_preview_at = now()
   where user_id = p_user;
  return jsonb_build_object('allowed', true, 'remaining', p_limit - v_row.preview_count - 1);
end;
$$;

-- A preview whose model call failed is not counted and starts no cooldown.
create function public.release_voice_preview(p_user uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.persona_preview_limits
     set preview_count = greatest(preview_count - 1, 0), last_preview_at = null
   where user_id = p_user;
$$;

revoke all on function public.reserve_voice_preview(uuid, int, int) from public, anon, authenticated;
revoke all on function public.release_voice_preview(uuid) from public, anon, authenticated;
grant execute on function public.reserve_voice_preview(uuid, int, int) to service_role;
grant execute on function public.release_voice_preview(uuid) to service_role;

commit;
