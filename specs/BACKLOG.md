# Narwi backlog

Ordered by priority. Updated 2026-12-28.
Rule until launch: an item enters "Before launch" only if a stranger could not safely use the app without it.

## Before launch

| # | Item | Why it blocks | Size | State |
|---|---|---|---|---|
| 1 | Close the open AI routes | Anyone could spend our AI credit without signing in | S | Done 12-22 (90999ab) |
| 2 | Convert stored clips to Opus | 821 WAV clips take 1,014 MB, over Supabase's free limit; grace ends **2027-01-12** | S | Done 12-23: live storage 1,650 MB → 731 MB |
| 3 | Daily limits on every paid call | Paid calls skipped the daily limits | M | Done 12-25 (53c5947), migration applied |
| 4 | Chat on OpenRouter, without re-sending the book per question | The whole book was read for each question | M | Done 12-25 (53c5947): outline, then needed pages; 20 / 50 / 100 questions a day |
| 5 | Password reset, email verification, Google sign-in | No reset page; sign-up confirms any address without checking it | M | Keep Supabase Auth; needs a domain for the emails |
| 6 | Privacy, terms, copyright contact, account section with display name and delete my account | People upload books and can share them publicly | S | **Next** |
| 7 | Hosting | See notes | M | Needs owner's choice of host |
| 8 | Payments for subscriptions | Basic and Pro cannot be bought (added by owner 12-25) | L | PayPal being evaluated. Fix prices first |
| 9 | Old page-player audio | 478 MB keeps Supabase over its limit; grace ends **2027-01-12** | S | Done 12-25: 109 files and 104 rows deleted; live storage about 294 MB |
| 10 | Owner test on desktop and phone | Sign-up to sample book; sharing with a second account | S | Testing under way |
| 11 | Phone layout | The side menu left no room for the page on a phone | M | Done 12-28 (381ece0): bottom tab bar, Library, Settings and Analytics fit |

**3.** Retire the old page player if nothing opens it any more; otherwise count its audio like any other. Chat: proposed 5 questions a day on Free.

**7.** One server: the backend already serves the built frontend in production. Must be set for that host: `trust proxy`
(today every visitor would share one 100-requests-per-15-minutes limit behind a proxy), allowed origins (today any
origin is accepted), and a plan for Supabase's free project pausing after about 7 idle days.

## Launch without

- **Premium and Standard tiers.** First epic after launch.

## After launch

1. **Premium and Standard tiers** — [epic](2026-12-22-premium-standard-tiers.md)
2. **Prices** (needed before launch item 8). At full daily use, audio and text cost us about $4.80 a month on Free (10 min a day),
   $14.40 on Basic (30 min, sold at $5) and $28.70 on Pro (60 min, sold at $15). Most people use far less, but the
   limits or prices need another look before anyone can pay.
3. Narrator name on Discover cards (the backend already sends it).
4. **Move files to Cloudflare R2.** Not needed yet: live storage is about 294 MB of 1 GB. Check the free download limit first.
5. Redesign of the remaining pages, and the rest of the [page audit](2026-12-25-page-audit.md).
6. Remove leftover files: `imageRoutes`, `audioRoutes` and their controllers, `AuthForm.tsx`, the root `test-*.js` and
   `check-books.js` scripts, the empty `reading_sessions` table.

## Later ideas

Open-source release, desktop app with local models, live audio questions, podcast-style audio, mind maps, quiz cards,
presentations, videos, and the social app built from book pages and chapters.
