#!/usr/bin/env node
// Read or change a plan's daily minutes of new audio (plans.daily_minutes). A change takes effect on
// the next request: the backend reads the row per request, so there is no deploy or restart.
//   node scripts/set-plan-minutes.js                       list the plans with their worst-case monthly cost
//   node scripts/set-plan-minutes.js <plan> <minutes>      dry run: show the change and its new worst-case cost
//   node scripts/set-plan-minutes.js <plan> <minutes> --apply   write it
const config = require('../src/config');
const supabaseService = require('../src/services/supabaseService');

// Measured 2026-12-16 over all test sessions (718 clips, 151 pages): reading a page's text costs
// $0.0058 and a page is about 2.36 minutes of audio, so text reading adds this much per audio minute.
const TEXT_READING_USD_PER_PAGE = 0.0058;
const AUDIO_MINUTES_PER_PAGE = 2.36;
const DAYS_PER_MONTH = 30;

const costPerMinute = config.llm.openrouter.ttsUsdPerAudioSecond * 60 + TEXT_READING_USD_PER_PAGE / AUDIO_MINUTES_PER_PAGE;
const worstCaseMonthlyUsd = (minutes) => minutes * DAYS_PER_MONTH * costPerMinute;
const usd = (value) => `$${value.toFixed(2)}`;

async function listPlans() {
  const { data, error } = await supabaseService.adminClient
    .from('plans')
    .select('id, name, price_cents, currency, daily_minutes, active')
    .order('sort_order', { ascending: true });
  if (error) throw error;
  return data;
}

function describe(plan, minutes = plan.daily_minutes) {
  return `${plan.id.padEnd(8)} ${String(minutes).padStart(4)} min/day  price ${usd(plan.price_cents / 100)} ${plan.currency}  worst case ${usd(worstCaseMonthlyUsd(minutes))}/month`;
}

(async () => {
  const [planId, minutesArg] = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
  const apply = process.argv.includes('--apply');
  const plans = await listPlans();

  if (!planId) {
    console.log(`Cost per new minute: ${usd(costPerMinute)} (audio + text reading). Worst case = minutes x ${DAYS_PER_MONTH} days.`);
    plans.forEach((plan) => console.log(describe(plan)));
    return;
  }

  const plan = plans.find((p) => p.id === planId);
  if (!plan) throw new Error(`No plan "${planId}". Plans: ${plans.map((p) => p.id).join(', ')}`);
  const minutes = Number(minutesArg);
  if (!Number.isInteger(minutes) || minutes < 0) throw new Error('Minutes must be a whole number, 0 or more');

  console.log(`before: ${describe(plan)}`);
  console.log(`after:  ${describe(plan, minutes)}`);
  if (!apply) return console.log('Dry run. Add --apply to write.');

  const { error } = await supabaseService.adminClient.from('plans').update({ daily_minutes: minutes }).eq('id', plan.id);
  if (error) throw error;
  console.log(`Updated ${plan.id} to ${minutes} minutes a day. It applies from the next request.`);
})().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
