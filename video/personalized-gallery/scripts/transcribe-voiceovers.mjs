// Transcribes every voiceover (public/voice/<id>.mp3) with the same Whisper model the Caption Studio uses, in Node, and writes word
// timestamps to src/voiceWords.json: { <id>: [{ text, start, end }] } in seconds. Free and offline once the model is cached.
// Usage: node scripts/transcribe-voiceovers.mjs [id ...]   (needs ffmpeg; the first run downloads ~80 MB to ~/.cache or CACHE_DIR)
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { pipeline, env } from '@huggingface/transformers';

const MODEL = 'onnx-community/whisper-base_timestamped';
const OUT = 'src/voiceWords.json';
if (process.env.CACHE_DIR) env.cacheDir = process.env.CACHE_DIR;

const ids = process.argv.slice(2).length
  ? process.argv.slice(2)
  : readdirSync('public/voice').filter((f) => f.endsWith('.mp3')).map((f) => f.replace(/\.mp3$/, '')).sort();
const words = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};

// 16 kHz mono float32 samples, which is what Whisper takes
const samples = (file) => {
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', '16000', '-'], { maxBuffer: 1 << 28 });
  return new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
};

const asr = await pipeline('automatic-speech-recognition', MODEL, { dtype: 'q8' });
for (const id of ids) {
  const out = await asr(samples(`public/voice/${id}.mp3`), { chunk_length_s: 30, stride_length_s: 5, task: 'transcribe', language: 'en', return_timestamps: 'word' });
  words[id] = (out.chunks ?? [])
    .map((c) => ({ text: String(c.text).trim(), start: +(c.timestamp?.[0] ?? 0).toFixed(2), end: +(c.timestamp?.[1] ?? c.timestamp?.[0] ?? 0).toFixed(2) }))
    .filter((w) => w.text);
  console.log(id, '|', words[id].map((w) => w.text).join(' '));
}
writeFileSync(OUT, JSON.stringify(Object.fromEntries(Object.entries(words).sort(([a], [b]) => a.localeCompare(b))), null, 1) + '\n');
