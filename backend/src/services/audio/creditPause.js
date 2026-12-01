const config = require('../../config');
const logger = require('../../utils/logger');

/**
 * Process-wide "audio paused" state. When the TTS provider answers out of credit (OpenRouter 402), tts_segment
 * jobs are not claimed and no retry rounds are enqueued for config.jobs.creditPauseMs. The next job after
 * that probes the provider: a success clears the state, another 402 starts a new pause.
 */

const CREDIT_ERROR_CODE = 'PROVIDER_OUT_OF_CREDIT';
const REASON = 'provider_credit';

let pausedUntil = 0;

const isCreditError = (error) => Boolean(error) && error.code === CREDIT_ERROR_CODE;

function isPaused() {
  return Date.now() < pausedUntil;
}

/** Starts a pause (one warning per pause); failures of jobs already running during it change nothing. */
function trip(error) {
  if (isPaused()) return;
  pausedUntil = Date.now() + config.jobs.creditPauseMs;
  logger.warn('Voice provider is out of credit; audio generation paused', {
    pauseMs: config.jobs.creditPauseMs,
    error: String(error?.message || error).slice(0, 300),
  });
}

/** A TTS call worked: the credit is back. */
function clear() {
  if (pausedUntil) logger.info('Voice provider answers again; audio generation resumed');
  pausedUntil = 0;
}

/**
 * What a response carries so the reader can say why audio is not coming: {} unless audio is paused and
 * some clip is not ready, else { audioPause: { reason, retryAfterSeconds } }.
 * @param {{status: string}[]} items clip statuses of the response
 */
function noticeFor(items) {
  if (!isPaused() || !items.some((item) => item.status !== 'ready')) return {};
  return { audioPause: { reason: REASON, retryAfterSeconds: Math.max(Math.ceil((pausedUntil - Date.now()) / 1000), 1) } };
}

function reset() {
  pausedUntil = 0;
}

module.exports = { CREDIT_ERROR_CODE, REASON, isCreditError, isPaused, trip, clear, noticeFor, reset };
