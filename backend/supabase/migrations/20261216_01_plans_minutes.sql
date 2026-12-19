-- Plans in minutes of NEW audio per UTC day; already-voiced audio is free (owner 2026-12-16).
-- A clip counts against a user only when segment_audio.requested_by is that user and they have not
-- heard it before. Old clips have requested_by NULL, so they count as already voiced.
-- daily_page_usage, plans.daily_page_limit and record_page_listen stay until a later clean-up.

begin;

alter table public.plans add column daily_minutes int not null default 0 check (daily_minutes >= 0);

update public.plans set daily_minutes = 10 where id = 'free';
update public.plans set daily_minutes = 30 where id = 'basic';
update public.plans set daily_minutes = 60 where id = 'pro';

alter table public.segment_audio add column requested_by uuid references auth.users (id) on delete set null;

-- One row per clip a user has heard. Clips charged to the user's minutes have charged = true;
-- already-voiced clips are recorded with charged = false (they feed Voice Studio, never the limit).
create table public.listen_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  segment_audio_id uuid not null references public.segment_audio (id) on delete cascade,
  book_id uuid not null references public.books (id) on delete cascade,
  seconds numeric(8, 2) not null,
  charged boolean not null,
  usage_date date not null,                  -- UTC day the clip was first heard
  first_heard_at timestamptz not null default now(),
  primary key (user_id, segment_audio_id)
);

create index listen_usage_user_day_idx on public.listen_usage (user_id, usage_date);

alter table public.listen_usage enable row level security;

create function public.record_clip_listen(p_user uuid, p_clip uuid, p_book uuid)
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
  v_requested_by uuid;
  v_seconds numeric;
begin
  -- Serialise per user so two clips started at once cannot both take the last seconds.
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));

  select p.id, p.daily_minutes * 60 into v_plan, v_limit
    from public.subscriptions s join public.plans p on p.id = s.plan_id
   where s.user_id = p_user and s.status = 'active' and (s.ends_at is null or s.ends_at > now());
  if not found then
    select id, daily_minutes * 60 into v_plan, v_limit from public.plans where id = 'free';
  end if;

  select coalesce(sum(seconds), 0) into v_used
    from public.listen_usage where user_id = p_user and usage_date = v_today and charged;

  -- Heard before (any day): free, nothing to record.
  if exists (select 1 from public.listen_usage where user_id = p_user and segment_audio_id = p_clip) then
    return jsonb_build_object('allowed', true, 'counted', false, 'usedSeconds', v_used, 'limitSeconds', v_limit, 'plan', v_plan);
  end if;

  select requested_by, coalesce(duration_seconds, 0) into v_requested_by, v_seconds
    from public.segment_audio where id = p_clip;
  if not found then
    return jsonb_build_object('allowed', true, 'counted', false, 'usedSeconds', v_used, 'limitSeconds', v_limit, 'plan', v_plan);
  end if;

  -- Already voiced (someone else asked for it, or it predates requested_by): free, recorded uncharged.
  if v_requested_by is distinct from p_user then
    insert into public.listen_usage (user_id, segment_audio_id, book_id, seconds, charged, usage_date)
    values (p_user, p_clip, p_book, v_seconds, false, v_today);
    return jsonb_build_object('allowed', true, 'counted', false, 'usedSeconds', v_used, 'limitSeconds', v_limit, 'plan', v_plan);
  end if;

  -- One clip may run over: a clip is allowed while any time is left today.
  if v_used >= v_limit then
    return jsonb_build_object('allowed', false, 'counted', false, 'usedSeconds', v_used, 'limitSeconds', v_limit, 'plan', v_plan);
  end if;

  insert into public.listen_usage (user_id, segment_audio_id, book_id, seconds, charged, usage_date)
  values (p_user, p_clip, p_book, v_seconds, true, v_today);

  return jsonb_build_object('allowed', true, 'counted', true, 'usedSeconds', v_used + v_seconds, 'limitSeconds', v_limit, 'plan', v_plan);
end;
$$;

revoke all on function public.record_clip_listen(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.record_clip_listen(uuid, uuid, uuid) to service_role;

commit;
