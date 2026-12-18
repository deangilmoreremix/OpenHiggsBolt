// Renders every promo in src/studios.json (or ids given as args): with-BGM and no-BGM versions.
//   node scripts/render-all.mjs [id ...] [--no-bgm-only]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const noBgmOnly = args.includes('--no-bgm-only');
const ids = args.filter((a) => !a.startsWith('--'));
const all = JSON.parse(fs.readFileSync(path.join(root, 'src/studios.json'), 'utf8'));
const bgm = fs.existsSync(path.join(root, 'public/bgm/bgm.mp3')) ? 'bgm/bgm.mp3' : null;
fs.mkdirSync(path.join(root, 'out'), { recursive: true });
const failed = [];
for (const id of ids.length ? ids : all) {
  if (fs.existsSync(path.join(root, `out/${id}.mp4`)) && !process.argv.includes('--force')) continue; // resume
  // Narration, if a clip exists for this studio (public/vo/<id>.mp3).
  const voiceFile = path.join(root, `public/vo/${id}.mp3`);
  const voiceProps = fs.existsSync(voiceFile)
    ? { voice: `vo/${id}.mp3`, voiceSec: Math.round(parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', voiceFile]).toString()) * 100) / 100 }
    : {};
  const run = (suffix, props0, conc) => { const props = { ...props0, ...voiceProps }; return execFileSync('npx', ['remotion', 'render', 'src/index.ts', id, `out/${id}${suffix}.mp4`, `--props=${JSON.stringify(props)}`, '--codec=h264', '--crf=18', `--concurrency=${conc}`], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] }); };
  // A killed compositor (memory) is retried once with a single worker; one bad promo never stops the rest.
  try {
    try { run('', { bgm: null }, 2); } catch { run('', { bgm: null }, 1); }
    if (bgm && !noBgmOnly) run('-bgm', { bgm }, 1);
    console.log(`rendered ${id}`);
  } catch (e) {
    failed.push(id);
    console.error(`FAILED ${id}`);
  }
}
if (failed.length) { console.error(`failed: ${failed.join(', ')}`); process.exitCode = 1; }
