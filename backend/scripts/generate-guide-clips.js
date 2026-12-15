#!/usr/bin/env node
// Record the onboarding guide's spoken lines once (owner 2026-12-08: "record once"). Each line in
// frontend/src/onboarding/guideLines.json becomes frontend/public/guide/<id>.mp3 in Narwi's voice,
// edge silence trimmed. A line with a `voice` is a voice sample: spoken by that entry of `voices`
// with the instructions the persona created in onboarding builds, so it sounds like the book will.
// A line whose file exists is skipped, so re-running only records new lines;
// --force <id> records one again. Dry run by default (lists what would be recorded); --apply records.
//   node scripts/generate-guide-clips.js [--apply] [--force <id>]
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const llm = require('../src/services/llm');
const { pcmToWav } = require('../src/services/llm/audio');
const { trimSilence } = require('../src/services/audio/silence');
const voicePersonaService = require('../src/services/voicePersonaService');

const frontend = path.join(__dirname, '..', '..', 'frontend');
const guide = JSON.parse(fs.readFileSync(path.join(frontend, 'src', 'onboarding', 'guideLines.json'), 'utf8'));
const outDir = path.join(frontend, 'public', 'guide');
const PRICE_PER_SECOND = 0.000225; // TTS output, measured 2026-11-18
const CHARS_PER_SECOND = 13; // rough speaking rate, for the dry-run estimate only

const apply = process.argv.includes('--apply');
const forceAt = process.argv.indexOf('--force');
const force = forceAt > -1 ? process.argv[forceAt + 1] : null;

// The voice and instructions for one line: the guide's own, or a sample's persona settings.
function voiceFor(line) {
  if (!line.voice) return { baseVoice: guide.voice, styleInstruction: guide.style };
  const persona = guide.voices.find((v) => v.id === line.voice);
  if (!persona) throw new Error(`${line.id}: no voice "${line.voice}" in guideLines.json`);
  const styleInstruction = voicePersonaService.buildPrompt({ pace: persona.pace, tone: persona.tone, emotion: persona.emotion, speaking_style: 'narrative' });
  return { baseVoice: persona.id, styleInstruction };
}

function toMp3(wav, file) {
  const tmp = path.join(os.tmpdir(), `guide-${process.pid}.wav`);
  fs.writeFileSync(tmp, wav);
  try {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-ac', '1', '-b:a', '48k', file]);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const todo = guide.lines.filter((line) => line.id === force || !fs.existsSync(path.join(outDir, `${line.id}.mp3`)));
  const estimate = todo.reduce((sum, line) => sum + line.text.length / CHARS_PER_SECOND, 0);
  console.log(`${todo.length} of ${guide.lines.length} lines to record, about ${Math.round(estimate)} s, ~$${(estimate * PRICE_PER_SECOND).toFixed(3)}`);
  for (const line of todo) console.log(`  ${line.id} [${line.lang}${line.voice ? `, ${line.voice}` : ''}] ${line.text}`);
  if (!apply) return console.log('Dry run. Add --apply to record.');

  let seconds = 0;
  for (const line of todo) {
    const audio = await llm.synthesize({ text: line.text, ...voiceFor(line) });
    const trimmed = trimSilence(audio);
    toMp3(pcmToWav(trimmed), path.join(outDir, `${line.id}.mp3`));
    const length = trimmed.pcm.length / (trimmed.sampleRate * trimmed.channels * trimmed.bitsPerSample / 8);
    seconds += length;
    console.log(`  recorded ${line.id} (${length.toFixed(1)} s)`);
  }
  console.log(`Done: ${seconds.toFixed(1)} s, ~$${(seconds * PRICE_PER_SECOND).toFixed(3)}`);
})().then(() => process.exit(0), (error) => {
  console.error(error.message);
  process.exit(1);
});
