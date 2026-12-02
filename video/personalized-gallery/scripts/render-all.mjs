// Renders every reel to out/<id>.mp4 (1920x1080, or half that with SCALE=0.5, which is what the landing page serves) from one bundle
// (delete out/bundle after changing src/). Usage: node scripts/render-all.mjs [id ...]   (FORCE=1 redoes finished ones)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import businesses from '../src/businesses.json' with { type: 'json' };

const bundle = process.env.BUNDLE ?? 'out/bundle';
const scale = process.env.SCALE ? [`--scale=${process.env.SCALE}`] : [];
const browser = process.env.BROWSER ? ['--browser-executable', process.env.BROWSER] : [];
const ids = process.argv.slice(2).length ? process.argv.slice(2) : businesses.map((b) => b.id);
mkdirSync('out', { recursive: true });
if (!existsSync(bundle)) execFileSync('npx', ['remotion', 'bundle', 'src/index.ts', '--out-dir', bundle], { stdio: 'inherit' });
for (const id of ids) {
  const out = `out/${id}.mp4`;
  if (existsSync(out) && !process.env.FORCE) { console.log('skip', id); continue; }
  const t = Date.now();
  execFileSync('npx', ['remotion', 'render', bundle, id, out, '--crf=20', '--log=error', ...scale, ...browser], { stdio: 'inherit' });
  console.log('done', id, Math.round((Date.now() - t) / 1000) + 's');
}
