const supabaseService = require('../supabaseService');

/**
 * Subscription plans with a daily allowance of new audio, in minutes (plans.daily_minutes). Reads
 * here never count anything; counting happens only through record_clip_listen when a clip is handed out.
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

module.exports = { FREE_PLAN_ID, todayUtc, nextResetUtc, activePlanOf, getPlanUsage };
