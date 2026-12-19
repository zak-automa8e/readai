#!/usr/bin/env node
// Convert ready WAV clips to Ogg Opus (32 kb/s, ~12x smaller). Each clip is downloaded, its PCM
// transcoded, uploaded under the .ogg path and its row updated (audio_url, audio_format,
// size_bytes). The old .wav object is removed only after the row points at the new one.
// Safe to run twice: clips already stored as opus are skipped. Dry run by default; --apply writes.
//   node scripts/convert-clips-to-opus.js [--apply]
const config = require('../src/config');
const supabaseService = require('../src/services/supabaseService');
const { storagePath } = require('../src/services/audio/segmentAudioService');
const { pcmToOggOpus } = require('../src/services/audio/transcode');
const { wavInfo } = require('../src/services/llm/audio');

// The PCM inside a WAV buffer: the bytes of its 'data' chunk
function pcmOf(buf) {
  let offset = 12;
  while (offset + 8 <= buf.length) {
    const size = buf.readUInt32LE(offset + 4);
    if (buf.toString('ascii', offset, offset + 4) === 'data') return buf.subarray(offset + 8, offset + 8 + Math.min(size, buf.length - offset - 8));
    offset += 8 + size + (size % 2);
  }
  return null;
}

async function readyWavClips() {
  const { data, error } = await supabaseService.adminClient
    .from('segment_audio')
    .select('text_sha256, voice_snapshot_sha256, audio_url, audio_format, duration_seconds, size_bytes')
    .eq('status', 'ready')
    .eq('audio_format', 'wav');
  if (error) throw error;
  return data;
}

(async () => {
  const apply = process.argv.includes('--apply');
  const limitArg = process.argv.find((arg) => arg.startsWith('--limit='));
  const limit = limitArg ? parseInt(limitArg.split('=')[1], 10) : null;
  const all = await readyWavClips();
  const clips = limit ? all.slice(0, limit) : all;
  const totals = { clips: clips.length, converted: 0, failed: 0, bytesBefore: 0, bytesAfter: 0 };

  // A dry run only estimates: 32 kb/s is 4 KB per second of audio
  if (!apply) {
    const seconds = clips.reduce((sum, clip) => sum + Number(clip.duration_seconds || 0), 0);
    const bytesBefore = clips.reduce((sum, clip) => sum + Number(clip.size_bytes || 0), 0);
    const bytesAfter = Math.round(seconds * config.audio.opusBitrateKbps * 1000 / 8);
    console.log(JSON.stringify({
      mode: 'dry run',
      clips: clips.length,
      seconds: Math.round(seconds),
      mbBefore: Math.round(bytesBefore / 1048576),
      mbAfter: Math.round(bytesAfter / 1048576),
    }));
    console.log('Add --apply to convert.');
    return;
  }

  for (const clip of clips) {
    try {
      const res = await fetch(clip.audio_url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`download ${res.status}`);
      const wav = Buffer.from(await res.arrayBuffer());
      const info = wavInfo(wav);
      const pcm = pcmOf(wav);
      if (!info || !pcm) throw new Error('not a readable WAV');

      const buffer = await pcmToOggOpus({ pcm, sampleRate: info.sampleRate, channels: info.channels, bitsPerSample: info.bitsPerSample }, { bitrateKbps: config.audio.opusBitrateKbps });
      totals.bytesBefore += wav.length;
      totals.bytesAfter += buffer.length;
      totals.converted += 1;

      const path = storagePath(clip.voice_snapshot_sha256, clip.text_sha256, 'opus');
      await supabaseService.uploadFile(config.audio.storageBucket, path, buffer, { contentType: 'audio/ogg', upsert: true });
      await supabaseService.updateSegmentAudio(clip.text_sha256, clip.voice_snapshot_sha256, {
        audio_url: supabaseService.getFileUrl(config.audio.storageBucket, path),
        audio_format: 'opus',
        size_bytes: buffer.length,
      });
      // The row now points at the .ogg object; the old .wav is no longer reachable
      const oldPath = storagePath(clip.voice_snapshot_sha256, clip.text_sha256, 'wav');
      await supabaseService.deleteFile(config.audio.storageBucket, oldPath).catch((error) => {
        console.error(`clip ${clip.text_sha256.slice(0, 8)}: could not remove old wav: ${error.message}`);
      });
    } catch (error) {
      totals.failed += 1;
      console.error(`clip ${clip.text_sha256.slice(0, 8)}/${clip.voice_snapshot_sha256.slice(0, 8)}: ${error.message}`);
    }
  }

  totals.bytesBefore = Math.round(totals.bytesBefore / 1048576);
  totals.bytesAfter = Math.round(totals.bytesAfter / 1048576);
  console.log(JSON.stringify({ mode: apply ? 'APPLIED' : 'dry run', ...totals }));
  process.exit(totals.failed ? 1 : 0);
})().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
