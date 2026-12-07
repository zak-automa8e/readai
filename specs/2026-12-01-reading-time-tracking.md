# Reading-time tracking

Status: draft 2026-12-01, part of the approved order (sharing → fixes → **reading time** → mini player →
redesign with real data). Goal: start recording real reading and listening time now, so the redesigned
Dashboard and Analytics have history to show. No new screens in this story beyond one small check.

## 1. What counts

- **Active time** in a book: the reader is open on a book and either audio is playing, or the tab is visible
  and the user did something (scroll, click, key, page turn) in the last 2 minutes.
- Read mode and Listen mode are both tracked; each session records its mode.
- A **session** is a run of active time on one book with no gap over 10 minutes. Switching book ends it.
- Time while the mini player (next epic) plays outside the reader counts too: the heartbeat lives with
  playback state, not with the reader page.

## 2. Data

Migration `20261201_01_reading_time_sessions.sql` (owner applies in the dashboard). Not `reading_sessions`: the
base schema already has an unrelated, unused table by that name, which made the first version fail on 12-01.

```sql
create table public.reading_time_sessions (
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
create index reading_time_sessions_user_started_idx on public.reading_time_sessions (user_id, started_at desc);
alter table public.reading_time_sessions enable row level security;
```

Timestamps are UTC. Day boundaries (streaks, "today") are computed later by the stats endpoint from the
viewer's time zone, so nothing about days is stored now.

## 3. API

`POST /api/reading/heartbeat` `{ bookId, mode, page, sessionId? }` (auth, per-user rate limit like playback):

- Caller must have read access (`pdfAccess.readAccess` = 'ok'); otherwise 403 as elsewhere.
- No `sessionId`, an unknown one, another user's, another book's, another mode, or `last_seen_at` older than
  10 minutes → new session. Otherwise add `min(now - last_seen_at, 75 s)` to `active_seconds`, set
  `last_seen_at` and `last_page`.
- Returns `{ sessionId }`.

The cap means a missed ping never inflates time, and a client cannot claim more than wall-clock time.

## 4. Frontend

- `hooks/useReadingHeartbeat.ts`: every 60 s while active (section 1), plus once on becoming active and
  once on `visibilitychange` to hidden / `pagehide` (via `navigator.sendBeacon` or `fetch keepalive`).
- Mounted where the reader's playback and current book are known; kept out of `useSegmentPlayback.ts`
  (near the file-size cap).
- No visible UI. Failures are silent (logged once), never a toast.

## 5. Acceptance criteria

- [ ] Reading 5 minutes with page turns records one session of about 300 s; idling 5 minutes with no audio
      adds nothing after the 2-minute grace.
- [ ] Listening with the tab hidden keeps counting.
- [ ] A 15-minute gap starts a new session; switching book or mode starts a new session.
- [ ] A reader of a book that went private or was deleted gets 403 and the client stops pinging.
- [ ] Owner check: after a short session, a read-only query shows the row (the stats screens come with
      the redesign epic).

## 6. Out of scope

Stats endpoint and screens (redesign epic), goals, streak display, time-zone setting, backfill.
