const supabaseService = require('../supabaseService');
const config = require('../../config');
const logger = require('../../utils/logger');

/**
 * Subscription plans with a daily allowance of new audio, in minutes (plans.daily_minutes). Segment
 * clips are counted by record_clip_listen when handed out; the legacy page routes reserve seconds
 * before calling a model. Chat has its own daily question cap (config.limits).
 *
 * The plan rules mirror record_clip_listen: an active subscription that has not ended gives its
 * plan; anything else is the free plan. The day is the UTC date.
 */

const FREE_PLAN_ID = 'free';

function todayUtc(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

// When today's count starts over: the next UTC midnight
function nextResetUtc(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

function activePlanOf(subscription, now = new Date()) {
  if (!subscription || subscription.status !== 'active' || !subscription.plans) return null;
  if (subscription.ends_at && Date.parse(subscription.ends_at) <= now.getTime()) return null;
  return subscription.plans;
}

/**
 * The user's plan and today's usage in seconds of new audio.
 * @param {string} userId
 * @param {{now?: Date}} [options]
 * @returns {Promise<{plan: string, name: string, limitSeconds: number, usedSeconds: number, remainingSeconds: number}>}
 */
async function getPlanUsage(userId, { now = new Date() } = {}) {
  const [subscription, usedSeconds] = await Promise.all([
    supabaseService.getSubscription(userId),
    supabaseService.getListenSecondsOn(userId, todayUtc(now)),
  ]);
  const plan = activePlanOf(subscription, now) || await supabaseService.getPlan(FREE_PLAN_ID);
  if (!plan) throw new Error('The free plan row is missing from plans');

  const limitSeconds = plan.daily_minutes * 60;
  return {
    plan: plan.id,
    name: plan.name,
    limitSeconds,
    usedSeconds,
    remainingSeconds: Math.max(limitSeconds - usedSeconds, 0),
  };
}

/** A paid call refused by a daily cap; routes send `status` and `body` as they are. */
class QuotaError extends Error {
  constructor(status, body) {
    super(body.error);
    this.name = 'QuotaError';
    this.status = status;
    this.body = body;
  }
}

// No count, no paid call
function unavailable(error) {
  logger.error('Daily limit check failed; is migration 20261222_01_daily_caps.sql applied?', { error: error.message });
  return new QuotaError(503, { error: 'Daily limits cannot be checked right now. Please try again later.', code: 'LIMIT_CHECK_UNAVAILABLE' });
}

/** Hold `seconds` of today's allowance; returns the id to settle or release. */
async function reserveSeconds(userId, bookId, seconds) {
  let held;
  try {
    held = await supabaseService.reserveListenSeconds(userId, bookId, seconds);
  } catch (error) {
    throw unavailable(error);
  }
  if (!held.allowed) {
    throw new QuotaError(402, {
      error: 'DAILY_LIMIT_REACHED',
      message: "Today's time for new audio is used up. Already-voiced audio still plays.",
      usedSeconds: held.usedSeconds,
      limitSeconds: held.limitSeconds,
      remainingSeconds: 0,
      plan: held.plan,
      resetsAt: nextResetUtc().toISOString(),
    });
  }
  return held.id;
}

// After the paid call: a failure to correct the count is logged, never returned to the user
async function settleSeconds(id, seconds) {
  try {
    await supabaseService.setListenUsageSeconds(id, seconds);
  } catch (error) {
    logger.error('Could not settle reserved seconds', { id, error: error.message });
  }
}

async function releaseSeconds(id) {
  try {
    await supabaseService.deleteListenUsage(id);
  } catch (error) {
    logger.error('Could not release reserved seconds', { id, error: error.message });
  }
}

/** Count one chat question against the plan's daily cap; returns the id to release if the model fails. */
async function reserveChatQuestion(userId) {
  const caps = config.limits.chatQuestionsPerDay;
  let limit;
  let id;
  try {
    const { plan } = await getPlanUsage(userId);
    limit = caps[plan] ?? caps[FREE_PLAN_ID];
    id = await supabaseService.recordChatQuestion(userId, limit);
  } catch (error) {
    throw unavailable(error);
  }
  if (!id) {
    throw new QuotaError(429, {
      error: 'CHAT_DAILY_LIMIT_REACHED',
      message: `You have asked your ${limit} questions for today. You can ask again after midnight UTC.`,
      limit,
      resetsAt: nextResetUtc().toISOString(),
    });
  }
  return id;
}

async function releaseChatQuestion(id) {
  try {
    await supabaseService.deleteChatQuestion(id);
  } catch (error) {
    logger.error('Could not release a chat question', { id, error: error.message });
  }
}

/** Count new pages against the plan's daily extraction cap; returns the ones that may be extracted. */
async function reservePages(userId, extractionId, pages) {
  const caps = config.limits.extractionPagesPerDay;
  let limit;
  let granted;
  try {
    const { plan } = await getPlanUsage(userId);
    limit = caps[plan] ?? caps[FREE_PLAN_ID];
    granted = await supabaseService.reserveExtractionPages(userId, extractionId, pages, limit);
  } catch (error) {
    throw unavailable(error);
  }
  if (!granted.length) {
    throw new QuotaError(429, {
      error: 'PAGES_DAILY_LIMIT_REACHED',
      message: `Your ${limit} new pages for today are used up. Pages already prepared still work.`,
      limit,
      resetsAt: nextResetUtc().toISOString(),
    });
  }
  return granted;
}

async function releasePages(userId, extractionId, pages) {
  try {
    await supabaseService.deleteExtractionUsage(userId, extractionId, pages);
  } catch (error) {
    logger.error('Could not release reserved pages', { extractionId, pages, error: error.message });
  }
}

/** The extraction cap when the user has used it up today, else null. */
async function pagesLimit(userId) {
  try {
    const { plan } = await getPlanUsage(userId);
    const caps = config.limits.extractionPagesPerDay;
    const limit = caps[plan] ?? caps[FREE_PLAN_ID];
    const used = await supabaseService.countExtractionPages(userId, todayUtc());
    return used >= limit ? { limit, resetsAt: nextResetUtc().toISOString() } : null;
  } catch (error) {
    logger.error('Could not read the page count', { error: error.message });
    return null;
  }
}

/** Hold generation seconds for clips about to be queued; `granted` holds the text hashes that may be. */
async function reserveGeneration(userId, bookId, voiceHash, clips) {
  try {
    const granted = await supabaseService.reserveGenerationSeconds(
      userId, bookId, voiceHash,
      clips.map((c) => c.textSha256), clips.map((c) => c.seconds),
      config.limits.generationCeilingMultiplier,
    );
    return { granted: new Set(granted) };
  } catch (error) {
    return { granted: new Set(), unavailable: unavailable(error) };
  }
}

// Correcting the count never fails the work that was done
async function logged(what, work) {
  try {
    await work();
  } catch (error) {
    logger.error(`Could not ${what}`, { error: error.message });
  }
}

const settleGeneration = (textSha256, voiceHash, seconds) => logged('settle generation seconds', () => supabaseService.settleGenerationUsage(textSha256, voiceHash, seconds));
const releaseGeneration = (textSha256, voiceHash) => logged('release generation seconds', () => supabaseService.releaseGenerationUsage(textSha256, voiceHash));
const releaseBookGeneration = (bookId) => logged('release a deleted book\'s generation seconds', () => supabaseService.releaseBookGenerationUsage(bookId));

/** Whether a page or clip has failed too often today to be queued again. */
function retriesSpent(jobs) {
  const today = todayUtc();
  return jobs.filter((job) => job.status === 'failed' && String(job.created_at).startsWith(today)).length >= config.limits.failedRoundsPerDay;
}

module.exports = {
  pagesLimit,
  reserveGeneration,
  settleGeneration,
  releaseGeneration,
  releaseBookGeneration,
  retriesSpent,
  reservePages,
  releasePages,
  FREE_PLAN_ID,
  todayUtc,
  nextResetUtc,
  activePlanOf,
  getPlanUsage,
  QuotaError,
  reserveSeconds,
  settleSeconds,
  releaseSeconds,
  reserveChatQuestion,
  releaseChatQuestion,
};
