// Re-voices two sentences whose numbers the live app has outgrown (AI apps: 39 live, said 38; Edit Studio: 21+ tools, said 14).
// Same voice and speed as tts_fix142.mjs (Kokoro am_michael, speed 1.18).
//   cd <dir with kokoro-js installed> && cp .../tts_fixes.mjs . && node tts_fixes.mjs <outdir>
import { KokoroTTS } from 'kokoro-js';
const dir = process.argv[2] || '.';
const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' });
for (const [name, text] of [['tts_tools_fix', 'A shelf of over 20 purpose tools.'], ['tts_apps_fix', 'A catalog of nearly 40 ready made apps.']]) {
  const a = await tts.generate(text, { voice: 'am_michael', speed: 1.18 });
  await a.save(`${dir}/${name}.wav`);
  console.log('wrote', name, (a.audio.length / a.sampling_rate).toFixed(2) + 's');
}
