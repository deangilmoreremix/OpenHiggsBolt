// Re-voices the one sentence that quoted a template count ("142") that the live app has since outgrown (it shows 151).
// Same voice as the original narration (Kokoro am_michael); speed 1.18 makes the speech 3.30 s vs 3.24 s originally.
//   mkdir tts && cd tts && npm init -y && npm i kokoro-js@1.2.1 && cp ../tts_fix142.mjs . && node tts_fix142.mjs <out.wav>
import { KokoroTTS } from 'kokoro-js';
const out = process.argv[2] || 'tts_142_fix.wav';
const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' });
const a = await tts.generate("There's a design library with over 140 templates.", { voice: 'am_michael', speed: 1.18 });
await a.save(out);
console.log('wrote', out, (a.audio.length / a.sampling_rate).toFixed(2) + 's');
