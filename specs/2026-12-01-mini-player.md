# Mini player

Status: 2026-12-01, owner request 11-28 ("if I leave it playing … a nice small play bar that floats on top of the
other pages: pause, one click back to the book, volume, next or previous page"). Order: after reading-time
tracking, before the redesign.

## 1. Behaviour

- Leaving the reader **while audio plays** keeps it playing, and a small bar floats over every other page.
- Leaving while paused or stopped shows no bar; nothing keeps running.
- Once shown, the bar stays while the user pauses and resumes from it. Its close button stops audio and hides it.
- The bar: cover thumbnail + title (click → back to the reader at the current page, `readPath(id)`), previous
  page, play/pause, next page, volume (same `readai:volume` preference as the reader), close. While audio is
  preparing or paused for credit, the same label the reader's NowPlayingBar shows.
- Opening another book stops the old one (the reader is keyed by book, as today). Logging out stops it.
- Desktop (owner, 12-02): docked as a row under the page content, beside the sidebar, the full width of the
  page column, so pages end above it instead of behind it. Three zones: the book (cover, title, author, page);
  voice picker, previous page/paragraph, play, next paragraph/page over the whole-book seek bar, play centred;
  daily pages, volume slider, open reader, close. Mobile: one row (book, previous, play, next, close).
- Works for both players: Listen books (segment player) and Read books (page player; `capturePage` already
  renders pages straight from pdf.js, so it does not need the on-screen canvas).

## 2. Shape

```diff
  AppRouter
- ├─ /read → ReadingLayout → Index → ReadingRoomProvider(key=book) → ReadingRoom
- └─ other → AppLayout → pages
+ └─ PlaybackHost                      reader state lives here, outside the routes
+    └─ ReadingRoomProvider(key=book)   mounted while a book is open (on /read, or playing elsewhere)
+       ├─ /read → ReadingLayout → ReadingRoom
+       └─ other → AppLayout → pages + MiniPlayer (when "carried")
```

- `ReadingRoomProvider` moves from `pages/Index.tsx` to wrap the routes (both layouts) in `AppRouter`.
- **Carried** = not on `/read` and the provider kept playing. Leaving `/read` while not playing clears the
  open book's playback (the provider may unmount or idle; pick the simplest that releases audio and timers).
- `useBookFromUrl` acts **only on `/read`** (today it would rewrite `?book=` and redirect to /library on every page).
- Reader-only work (PDF canvas measuring, pane layout, selection) must not run or error off `/read`; refs are
  null there.
- Reading-time heartbeat (`useReadingHeartbeat`): off `/read` it counts **only while audio plays** — browsing
  the Library is not reading.

## 3. Acceptance criteria

- [ ] Play a Listen book, go to Library: audio continues without a gap, the bar shows; pause/play, next/previous
      page, volume work from it; the cover click returns to the reader on the page now playing.
- [ ] Same for a Read-mode book's page audio.
- [ ] Leave the reader paused: no bar, no audio, no requests.
- [ ] Close on the bar stops audio and hides the bar; opening another book stops the first.
- [ ] Reload on any page: no stray redirect; `/read?book=` still reopens the book.
- [ ] The reader itself behaves exactly as before (position save, resume, mode switch, credit-pause notice).
