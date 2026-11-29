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
for (const id of ids.length ? ids : all) {
  const run = (suffix, props) =>
    execFileSync('npx', ['remotion', 'render', 'src/index.ts', id, `out/${id}${suffix}.mp4`, `--props=${JSON.stringify(props)}`, '--codec=h264', '--crf=18'], { cwd: root, stdio: 'inherit' });
  run('', { bgm: null });
  if (bgm && !noBgmOnly) run('-bgm', { bgm });
}
