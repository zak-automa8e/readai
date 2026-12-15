# 2c — Audio-guided onboarding after sign-up

**Story.** As a new reader, I want a short spoken walkthrough right after I create my account, so that within about a minute I am listening to a book in my language and my chosen voice.

**Status.** Build APPROVED by the owner 2026-12-15.

**Design (owner-approved 2026-12-12, prototype rounds 1–4).** Reference: `readai/prototypes/onboarding/` (untracked — the live mock of the final pick is round 4, design **T3**).

```text
/welcome  (full screen, no sidebar)
├── left:  the letter (B2)    every guide line stays on the page as a paragraph;
│                             earlier lines turn grey; the word being said is marked in red ink
├── right: Narwi lockup · step title · step controls · Back / Continue
│   1 Language    English | العربية           → switches the UI + guide language live
│   2 Voice       V2 rows: ▶ plays a sample, the row picks; pick tagged "Your default"
│   3 First book  Upload a PDF | Start with the sample
└── Start reading → T3: the form fades, the letter turns over at its spine,
                    the reader is underneath, already playing the book
```

## Tech notes

- **Sign-up signs in.** `Auth.tsx` today sends a new account back to Sign in with "Account created". After a successful `signUp`, call `signIn` with the same credentials, then go to `/welcome`. The backend already auto-confirms the email (`authController.register`, `email_confirm: true`).
- **When onboarding shows.** Only straight after sign-up (navigation state), with no stored "onboarded" flag. That avoids a DB change; a returning user never sees it. *(If you want it resumable after a refresh, that needs a `user_profiles` column — schema change, ask first.)*
- **Route.** `/welcome` sits inside `ProtectedRoute`, outside the sidebar layout in `AppRouter.tsx`.
- **Language.** Step 1 writes the existing UI language (`UIContext`, `LANG_STORAGE_KEY`).
- **Default voice.** A new user has no personas. Picking a voice creates one from that base voice with `is_default: true` (`voicePersonaService.createPersona`). The reader already picks the default persona (`useVoiceChoice.ts`).
- **Voices offered.** The four from `voicePersonaConfig.baseVoices` in the prototype: Schedar, Enceladus, Algieba, Alnilam.
- **Guide audio.** Recorded clips, not live TTS. Every line goes in `frontend/src/onboarding/guideLines.json` (EN + AR) and is recorded with `backend/scripts/generate-guide-clips.js --apply`. The 4 guide lines × 2 languages, plus 4 voice samples × 2 languages, make 16 clips, about $0.03. The script records every line in one voice, so the voice samples need a per-line `voice` field.
- **Word marking.** Each guide line needs word timings to mark the word being said. One clip per clause, as Login does, is the proven route; per-word timing is not built.
- **Upload.** Step 3 offers Upload and the sample (see below). Reuse the existing add-book flow (`AddBookModal` logic); its reader link is `readPath`.
- **Already playing.** The reader must start playback on arrival. Whether `useBookFromUrl` / `PlaybackHost` supports autoplay from a link is **unverified**. Check it first.
- **Motion.** T3 as in the prototype (CSS 3D turn, about 1.4 s). Under `prefers-reduced-motion`, a plain cut.
- **Files.** Keep every file under the 5,000-token cap: split `/welcome` into a page plus `onboarding/` components.

## Sample book (2d, owner decision 2026-12-15)

- **The sample is the owner's current book:** كتاب الداء والدواء, ابن قيم الجوزية, book id `0ea3c261-f6a5-48c9-bbe5-feee785e4ab1`. It is already `visibility = 'public'` with `rights_confirmed_at` set, so it needs no DB change. It is Arabic only, and English users are offered it too.
- **Start with the sample** calls the existing `POST /api/books/:bookId/add-to-library`, then opens the reader. The id lives in config (`VITE_SAMPLE_BOOK_ID`), not in code.
- **Already voiced:** pages 5–109 have ready clips in Algieba (561 segments, checked 2026-12-15). Clips are keyed by text plus voice snapshot, so a new user reuses them only if their persona builds the same instructions: base `Algieba`, role narrator, pace normal, tone dramatic, emotion enthusiastic. The Algieba row in step 2 must create exactly that persona. Any other voice generates fresh audio against the user's free daily pages (owner accepts this).
- Pages the owner hasn't listened to yet generate on demand like any book. No pre-generation.

## Acceptance criteria

- [ ] Creating an account lands on `/welcome`, signed in, with no Sign in screen in between.
- [ ] Each step plays its guide line on arrival, word marking follows the voice, and the speaker button replays it.
- [ ] Earlier guide lines stay on the letter in grey; the current one reads in full ink.
- [ ] Choosing العربية switches the page to Arabic RTL and the guide to Arabic straight away; English switches back.
- [ ] In the voice step, ▶ plays that voice's sample without picking it, and tapping the row picks it and tags it "Your default"; Continue stays disabled until a voice is picked.
- [ ] After onboarding, the picked voice is the user's default persona (shown as default in Voice Studio and Settings).
- [ ] Upload or the sample adds the book to the library; Start reading runs the T3 turn and the reader opens on that book, already playing in the picked voice.
- [ ] With reduced motion on, Start reading cuts straight to the reader.
- [ ] Back works on steps 2–3 without losing earlier answers.
- [ ] A user who signs in normally never sees `/welcome`.

## Definition of done (agent-checkable)

- `cd frontend && npx tsc --noEmit -p tsconfig.app.json` and `npm run build` pass.
- `cd backend && npx jest` stays green.
- `node scripts/sync-brand.mjs --check` passes; no file over 5,000 tokens (bytes/4).
- All 16 clips exist under `frontend/public/guide/`, and every `id` in `guideLines.json` has one.
- Headless screenshots of `/welcome` steps 1–3 in EN and AR, light and dark, plus a real-time frame check of the T3 turn.
- No emoji, accent bars or default gradients; the brand name appears only as the drawn mark.
