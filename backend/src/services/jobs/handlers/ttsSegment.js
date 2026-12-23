const segmentAudioService = require('../../audio/segmentAudioService');
const creditPause = require('../../audio/creditPause');
const planService = require('../../plans/planService');

/**
 * tts_segment jobs: generate one clip (text hash × voice snapshot hash). payload:
 *   { segmentId, textSha256, voiceHash, voiceSnapshot: {model, base_voice, instructions} }
 * A clip that is ready already ends the job without a provider call.
 */
module.exports = {
  // While the voice provider is out of credit the runner claims none of these
  isPaused: () => creditPause.isPaused(),

  async run(job) {
    const { row } = await segmentAudioService.generate(job.payload || {});
    if (row) await planService.settleGeneration(row.text_sha256, row.voice_snapshot_sha256, Number(row.duration_seconds));
    return null;
  },

  // Called once the job has failed for good: the row shows 'failed' and a later listen retries it
  async onFailed(job, error) {
    await segmentAudioService.markFailed(job.payload || {}, error);
    await planService.releaseGeneration(job.payload?.textSha256, job.payload?.voiceHash);
  },
};
