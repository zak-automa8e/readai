# Narwi backlog

Ordered by priority. Updated 2026-12-22, checked against the code and the live database that day.
Rule until launch: an item enters "Before launch" only if a stranger could not safely use the app without it.

## Before launch

| # | Item | Why it blocks | Size | State |
|---|---|---|---|---|
| 1 | Close the open AI routes | Anyone could spend our AI credit without signing in | S | Done 12-22 (90999ab) |
| 2 | Convert stored clips to Opus | 821 WAV clips take 1,014 MB, over Supabase's free limit; grace ends **2027-01-12** | S | Done 12-23: live storage 1,650 MB → 731 MB |
| 3 | Daily limits on every paid call | `/api/pages/text` and `/api/pages/audio` skip the daily minutes; chat has no daily limit at all | M | Built 12-23; run migration `20261222_01_daily_caps.sql` before using this code |
| 4 | Chat on OpenRouter, without re-sending the book per question | Chat still runs on the Google key directly and the model reads the whole book for each question | M | Testing: one outline per book, then send only the needed pages. If good, raise questions a day to 20 / 50 / 100 |
| 5 | Password reset and email | No "forgot password" on the sign-in page and no reset page; sign-up accepts any address unverified | S | |
| 6 | Privacy, terms, copyright contact, delete my account | People upload books and can share them publicly | S | |
| 7 | Hosting | See notes | M | Needs owner's choice of host |
| 8 | Owner test, then merge to `main` | Sign-up to sample book, on desktop and phone; sharing with a second account | S | |

**3.** Retire the old page player if nothing opens it any more; otherwise count its audio like any other. Chat: proposed 5 questions a day on Free.

**7.** One server: the backend already serves the built frontend in production. Must be set for that host: `trust proxy`
(today every visitor would share one 100-requests-per-15-minutes limit behind a proxy), allowed origins (today any
origin is accepted), and a plan for Supabase's free project pausing after about 7 idle days.

## Launch without

- **Payments.** Launch as a free beta; plans can be assigned by hand. Fix the prices first, see below.
- **Premium and Standard tiers.** First epic after launch.

## After launch

1. **Premium and Standard tiers** — [epic](2026-12-22-premium-standard-tiers.md)
2. **Prices, then payments.** At full daily use, audio and text cost us about $4.80 a month on Free (10 min a day),
   $14.40 on Basic (30 min, sold at $5) and $28.70 on Pro (60 min, sold at $15). Most people use far less, but the
   limits or prices need another look before anyone can pay.
3. Narrator name on Discover cards (the backend already sends it).
4. Remove leftover files: `imageRoutes`, `audioRoutes` and their controllers, `AuthForm.tsx`, the root `test-*.js` and
   `check-books.js` scripts, the empty `reading_sessions` table.

## Later ideas

Open-source release, desktop app with local models, live audio questions, podcast-style audio, mind maps, quiz cards,
presentations, videos, and the social app built from book pages and chapters.
