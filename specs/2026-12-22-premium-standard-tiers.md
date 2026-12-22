# Epic: Premium and Standard tiers

**Status.** Backlog, after launch. Direction decided by the owner 2026-12-20 and 2026-12-22. Not started.

**Goal.** Everyone can listen without limit in a free Standard quality, and pays for more of the Premium quality.

| | Text from the page | Voice | Who gets it |
|---|---|---|---|
| **Premium** | Gemini | Gemini | Free plan: a small daily taste. Paid plans: more minutes a day |
| **Standard** | The PDF's own text, else waraqa | tiny-voca-arabic v2.1 | Everyone, unlimited |

Evidence: `backend/scripts/waraqa-eval/waraqa-vs-gemini.html`. The owner reviewed about 25 of the 43 differing pages
and the voice samples: Gemini is clearly better on both; the open models are good enough for a free tier.

## Rules for one book with mixed quality

```text
for each page the listener reaches
  premium audio already exists     → play it, free for everyone who can open the book
  Premium is on and minutes remain → make premium audio
  otherwise                        → make Standard audio
the tier changes only at the start of a page, never inside a paragraph
```

- **Minutes run out mid-book:** continue in Standard without stopping, with a short notice.
- **Standard voice reads the best text there is:** Gemini text when it exists, else the PDF's own text, else waraqa.
- **The mix is visible:** a Premium/Standard badge in the player and a tier map on the progress bar.
- **Per-book choice:** Premium while it lasts (default), Standard only (saves minutes), Premium only (asks instead of falling back).

## Stories

1. **Standard text** — M. Use the PDF's own text when it is clean, else waraqa, stored as a second extraction of the book.
   Maps waraqa's parts to our block roles, page types and cross-page joins (not tried yet).
2. **Standard voice** — M. tiny-voca as a voice family on a CPU worker. Arabic only: it skips Latin letters, so
   English books need another open voice or stay Premium only.
3. **Tier per page** — M. The rules above, decided when a page is prepared.
4. **Plans** — S. Minutes count premium audio only; the per-book choice is saved.
5. **Player** — S. Badge, notice, tier map.
6. **Server** — S. CPU worker (about 1.2 GB of memory per waraqa worker) and a fair-use guard.

## Open questions

- English books in Standard (story 2).
- Whether the free plan's premium taste stays at 10 minutes a day.

## Launch angle

Its own second announcement: "Narwi now reads Arabic books free and unlimited, on open models", crediting waraqa
(Apache-2.0) and tiny-voca-arabic (Apache-2.0), aimed at the people already following those projects.
