const supabaseService = require('./supabaseService');

const MAX_GAP_MS = 10 * 60 * 1000;
const MAX_CREDIT_SECONDS = 75;

/** Seconds a ping may add: the time since the last one, never more than the cap (a missed ping cannot inflate time). */
const creditFor = (lastSeenMs, nowMs) => Math.min(MAX_CREDIT_SECONDS, Math.max(0, Math.floor((nowMs - lastSeenMs) / 1000)));

/** Whether a ping continues this session: it is the caller's, on the same book and mode, and idle for at most 10 minutes. */
const continuable = (row, { userId, bookId, mode }, nowMs) =>
  Boolean(row)
  && row.user_id === userId
  && row.book_id === bookId
  && row.mode === mode
  && nowMs - Date.parse(row.last_seen_at) <= MAX_GAP_MS;

/**
 * Records one heartbeat and returns the session id. Continues the caller's session when it is still
 * live; otherwise starts a new one. The add is conditional on last_seen_at, so a lost race re-reads once
 * and, if it is lost again, leaves the stretch to the ping that won. A resumed ping (the reader came back
 * after an idle pause) only moves last_seen_at and the page: the pause is not reading time.
 */
async function recordHeartbeat({ userId, bookId, mode, page, sessionId, resumed = false, nowMs = Date.now() }) {
  const now = new Date(nowMs).toISOString();
  const target = { userId, bookId, mode };

  if (sessionId) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const row = await supabaseService.getReadingSession(sessionId);
      if (!continuable(row, target, nowMs)) break;
      const updated = await supabaseService.advanceReadingSession(row, {
        addSeconds: resumed ? 0 : creditFor(Date.parse(row.last_seen_at), nowMs),
        page,
        now,
      });
      if (updated) return updated.id;
      if (attempt === 1) return row.id;
    }
  }

  const created = await supabaseService.insertReadingSession({ userId, bookId, mode, page, now });
  return created.id;
}

module.exports = { recordHeartbeat, MAX_GAP_MS, MAX_CREDIT_SECONDS };
