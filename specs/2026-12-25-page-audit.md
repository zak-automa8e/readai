# Narwi page audit: real data and UX (2026-12-25)

Branch `feat/redesign-real-data`, working tree as found (chat code being edited elsewhere; chat history not reviewed).
**Static read only.** Nothing was run, no browser, no database, no `.env`. "Inferred" marks what needs a live check.
Paths are under `frontend/src/` unless they start with `backend/`.

**Verdict:** no mock data on any routed page. Lists and numbers come from the API and real tables.
The problems are wrong or missing values, developer UI shown to users, and dead ends.

## 1. Pages

| Page or surface | Data real? | Problems |
|---|---|---|
| Every page (app shell) | Yes | D1, D9, U1 |
| Sidebar, account menu | Yes: `user` from login, plan from `GET /api/plan` | U1 (mobile); collapse not remembered |
| Home `/` shelves | Yes: `GET /books/library` (`user_books` + `books`), position also from localStorage | D2, D3 |
| Home side panel | Yes: `GET /reading/stats` (`reading_time_sessions`) | "This week" is the last 7 days |
| Library `/library`, Continue strip, chips, list/grid | Yes: same library query | D2, D3, U3, U4 |
| Edit, delete, share dialogs, narrator picker | Yes: `books`, `segment_audio` | Narrator list OK |
| Add book modal | Writes real rows | D4, U5, U6 |
| Discover `/discover`, detail sheet, reviews, rating, report | Yes: `books`, `book_rating_stats`, `book_ratings` | Page count usually absent (D2). Paging OK |
| Voice Studio `/voices`, create/edit modal | Yes: `voice_personas`, usage from `listen_usage` | D5, D6, D7, U9 |
| Analytics `/analytics` | Yes: `reading_time_sessions`, paged past 1000 rows | D2; daily average divides by days before sign-up too |
| Settings: plan | Yes: `plans`, `subscriptions`, `listen_usage` | D8, U7 |
| Settings: prepare ahead, default voice, theme, language, CSV | All persisted and working | No account section (U11) |
| Sign in / sign up | Real. Sample passage is deliberate static content | U11, U12 |
| Welcome `/welcome` | Writes real persona and book | U8 |
| Reading room: PDF, text, thumbnails, outline | Yes: PDF, `segments` | None found |
| Now-playing bar, mini player | Yes | D10 (time is a marked estimate), U13 (inferred) |
| Chat, Explain | Yes: `ai_messages`, daily cap server-side | D11, U2 |
| Notes (pane and rail) | Yes: `book_notes` | Delete has no confirm (`components/NotesWindow.tsx:163`); no edit although the API has it |
| Unknown URL | n/a | Silently redirects to Home (`components/AppRouter.tsx:42`) |

## 2. Dummy, wrong or broken

**D1. Developer messages on every visit.** `components/BackendHealthCheck.tsx:15-82`, `i18n/common.ts:45`. Every load pops
"Connected: successfully connected to the backend server" for 5 s over the bottom corner. On failure, users are told to
"check it's running on port 3001". Fix: delete the success popup; show one plain "Can't reach Narwi, retrying". **S**

**D2. Page totals are missing for Read-mode books (the default).** Upload stores `total_pages: null`
(`backend/src/controllers/booksController.js:252`); it is written only by the Listen-mode extraction
(`extractionPlanner.js:200`, `processingController.js:64`). So those books never show "of N", a percentage, a progress
bar, a page count in "not started", or a count on Discover, even though the reader knows the number. Fix: count pages at
upload on the server (the PDF is already in memory for the thumbnail), and backfill. **S/M**

**D3. "Recently read" and Continue are stale until a full reload.** The reader saves position to the server
(`ReadingRoomContext.tsx:188`) but never updates `books` in `BooksContext`; `pages/Library.tsx:51` sorts by the old
`last_read_at`. The book you just read is not the one offered to resume. Fix: set `last_read_at`/`last_read_page` in
context on each save. **S**

**D4. Each upload reloads the whole library about 15 times.** `contexts/BooksContext.tsx:284` and `:359` poll for a
thumbnail every 2 s for 30 s, but check a stale `books` value, so they never stop early. Each pass sets `loading`, which
disables the Library action buttons, and spends the general limit (100 requests per 15 min per IP in production, shared
by library, notes, chat, stats). The server already returns the thumbnail in the upload reply. Fix: delete both loops. **S**

**D5. A voice can be saved with another voice's preview audio.** `components/voice/VoiceCreationModal.tsx:152` sends
`audioBlob`, which is never cleared: not on a settings change (`:178` clears only the URL), not on reopening for a
different voice. And editing without testing keeps the old clip, so Preview plays the old settings. Fix: clear the blob
with the URL and on open; drop the stored preview when voice settings change. **S**

**D6. Cooldown is reported as the daily limit.** The server answers 429 for a 30 s cooldown too
(`20261222_01_daily_caps.sql:238-240`); the modal says "Daily preview limit reached, try tomorrow". On voice cards it
says only "Could not play preview" (`pages/VoiceStudio.tsx:112`). Voices made in onboarding have no stored clip, so every
card Preview is a new paid call against 10 a day and is not saved. Fix: use `waitSeconds`; store the first clip; show
remaining previews. **S/M**

**D7. The reader's base voice is mislabelled.** The picker shows hard-coded "Zephyr"
(`hooks/useVoiceChoice.ts:6`, under `components/reading-room/`), but the Listen player sends no voice name and the server
uses `Sadaltager` (`backend/src/services/pageCacheService.js:11`). Read-mode page audio does use Zephyr, so the same label
means two voices. Fix: one server-owned default, shown by name. **S**

**D8. Settings shows prices nobody can pay and hides two of the three limits.** `components/settings/PlanSection.tsx:68-83`
lists prices with no upgrade control, and shows only audio minutes, not questions (20/50/100) or new pages
(300/1000/2000) per day. Fix: show all three with today's use; label paid plans "not available yet" or hide prices for
the free beta. **S** (M with usage counts)

**D9. Third-party editor script in production.** `frontend/index.html:17` loads `cdn.gpteng.co/gptengineer.js` (the
Lovable editor) for every visitor, with access to the session token in localStorage. Remove it. **S**

**D10. Fixed speech-rate estimate.** `BookProgressBar.tsx` uses 0.0999 s per character for every voice and pace. It is
marked "about", so low priority.

**D11. "Retrying book upload..." when nothing retries.** `components/ChatWindow.tsx:141` shows it after any preparation
failure (`i18n/readerAssistant.ts:31`); there is no retry. The message limiter also replies with plain text
(`backend/src/routes/chatRoutes.js:27-30`), so `response.json()` fails and the user sees a JSON parse error. Fix: a Retry
button; return JSON from both chat limiters. **S**

### Dead files (nothing imports them)
- `components/AuthForm.tsx`, `SimpleReadingArea.tsx`, `SimplePdfThumbnail.tsx`
- Empty: `PDFJSExpressViewer.tsx`, `SimplePDFViewer.tsx`, `components/globals.css`
- 17 unused `components/ui/*` (accordion, aspect-ratio, avatar, breadcrumb, calendar, carousel, chart, collapsible,
  command, context-menu, form, hover-card, input-otp, menubar, navigation-menu, pagination, table)
- `frontend/public/pdf-test.html` (ships publicly), `placeholder.svg`, the stray folder `frontend/public;C/`
- Not mounted: backend `imageRoutes.js`, `audioRoutes.js`. No caller: `resetPassword`, voice `getConfig`/`getMarketplace`
  (inferred from the files read)

## 3. UX, ranked by impact against effort

**U1. Phone layout is unusable outside the reader.** `components/layouts/AppLayout.tsx:11`, `Sidebar.tsx:41,59`: the
240 px sidebar stays open on a 375 px screen, leaving about 135 px for the page. Fix: bottom tabs or a drawer under
768 px. **M** (width inferred, not seen)

**U2. Limits arrive as surprises.** Chat has no "questions left"; the message says "midnight UTC"
(`i18n/readerAssistant.ts:52`) while listening shows local time. The page-preparation limit is never visible in advance.
Fix: "N questions left today" by the chat box; local reset time everywhere. **S/M**

**U3. Touch users can delete or share by accident.** `components/library/LibraryBookItems.tsx:118`: the action bar is
`opacity-0`, not disabled, so it still receives taps in the middle of the cover, and there is no hover to reveal it.
Fix: under `(hover: none)` show a visible "more" button and remove the invisible layer. **S** (inferred)

**U4. No way to tell a new user what to do with a fresh book.** Depends on D2: tiles read "Not started" with no length.
Also a failed library load ends in the "Your library is empty" state (`BooksContext` sets `libraryLoaded` on error),
which looks like data loss. Fix: error state with Try again. **S**

**U5. Add by link produces junk books.** `components/AddBookModal.tsx:173-215`: no title or author fields; a Google Drive
link becomes a book titled "uc"; the link is never checked to be a PDF, so a web page "succeeds" and fails later in the
reader; no "Read now" button afterwards. Fix: server fetches and verifies the PDF, asks for a title, returns the book. **M**

**U6. File upload gives no guidance.** 50 MB limit is not stated or checked before uploading; no drag and drop; a failed
upload reads "Failed to upload PDF" only. Success says "ready to read" for both paths. Fix: state and check the size,
accept a drop. **S**

**U7. Sign-in screen flashes after an hour away.** `contexts/AuthContext.tsx:98-104`: an expired session starts a refresh
but sets `loading` false at once, so the login page appears, then the app. Fix: await the refresh. **S**

**U8. The voice chosen in onboarding is not the voice heard with the sample.** A book you do not own plays in its narrator
voice (`useVoiceChoice.ts:22`), so "Your default" (`onboarding/welcomeCopy.ts:18`) is ignored on the first listen.
Fix: say "this book is read by X, yours applies to your own books", or voice the sample in the four offered voices. **S/M**

**U9. Voice Studio speaks in internals.** "Personas", "Prompt Logic:", and a generated sentence restating the three tags
(`pages/VoiceStudio.tsx`, `i18n/voice.ts`). Previews are Arabic only even in the English interface
(`backend/src/config/voicePersonaConfig.js:6`). Loading failure shows "You haven't created any voices"
(`VoiceStudio.tsx:50` ignores errors); Set as default has no error message. Fix: call them voices, drop the prompt box,
preview in the interface language, add error states. **S**

**U10. English leaks into the Arabic interface.** Server error text is shown as is: sign-in and sign-up
(`pages/Auth.tsx:58`, Supabase wording), upload, share, rating, report, chat errors. Chat timestamps also show seconds
(`ChatWindow.tsx:103`). First visit is always English, whatever the browser language (`contexts/UIContext.tsx:16`).
Fix: map error codes to the two languages; default from `navigator.language`. **M** (language default **S**)

**U11. No password reset, no account controls.** No "forgot password"; the backend route redirects to a
`/reset-password` page that does not exist. No change name or password, no delete account, no terms or privacy links.
Already backlog items 5 and 6. **M**

**U12. Sign-up accepts any address unverified** (`authController.js`, `email_confirm: true`), so a typo cannot be
recovered without U11. Part of backlog item 5. **S**

**U13. Player bar may clip at laptop-split widths.** `components/reading-room/NowPlayingBar.tsx:147-151` is one 56 px row
with `overflow-hidden` and many fixed-width controls; between 768 and about 1100 px the zoom and full-screen end would be
cut off. Fix: hide view controls below a container width. **S** (inferred, check in a browser)

**U14. Chat input is one line.** `components/ui/text-input.tsx:25`: no multi-line questions. Fix: auto-growing textarea,
Enter sends. **S**

## Suggested order
1. One sitting, all small: D1, D9, D4, D3, D5, D7, D11, U3, U7.
2. Next: D2 (with backfill), U1, D8 with U2, D6.
3. Then: U5, U10, U11 (with backlog 5 and 6).

## Noticed in passing (not audited)
`PUT /api/voice-personas/:id` passes the request body straight to the update (`voicePersonaController.js`,
`voicePersonaService.js updatePersona`), so a user can set any column on their own voice, including `is_featured` and
`is_public`. Worth a field allow-list before launch.
