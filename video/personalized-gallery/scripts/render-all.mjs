// Renders every reel to out/<id>.mp4 (16:9) and out/<shape>/<id>.mp4 (9x16, 1x1, 4x5) from one bundle (delete out/bundle after changing src/).
// 1920x1080 / 1080x1920 ..., or half that with SCALE=0.5, which is what the landing page serves.
// Usage: node scripts/render-all.mjs [id ...]
//   SHAPES=16x9,9x16,1x1,4x5 (default 16x9)  SCALE=0.5  FORCE=1 (redo finished ones)  BROWSER=/path/to/chromium  BUNDLE=out/bundle
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import businesses from '../src/businesses.json' with { type: 'json' };

const bundle = process.env.BUNDLE ?? 'out/bundle';
const scale = process.env.SCALE ? [`--scale=${process.env.SCALE}`] : [];
const browser = process.env.BROWSER ? ['--browser-executable', process.env.BROWSER] : [];
const shapes = (process.env.SHAPES ?? '16x9').split(',').map((s) => s.trim()).filter(Boolean);
const ids = process.argv.slice(2).length ? process.argv.slice(2) : businesses.map((b) => b.id);
mkdirSync('out', { recursive: true });
if (!existsSync(bundle)) execFileSync('npx', ['remotion', 'bundle', 'src/index.ts', '--out-dir', bundle], { stdio: 'inherit' });
for (const shape of shapes) {
  if (shape !== '16x9') mkdirSync(`out/${shape}`, { recursive: true });
  for (const id of ids) {
    const comp = shape === '16x9' ? id : `${id}-${shape}`;
    const out = shape === '16x9' ? `out/${id}.mp4` : `out/${shape}/${id}.mp4`;
    if (existsSync(out) && !process.env.FORCE) { console.log('skip', shape, id); continue; }
    const t = Date.now();
    execFileSync('npx', ['remotion', 'render', bundle, comp, out, '--crf=20', '--log=error', ...scale, ...browser], { stdio: 'inherit' });
    console.log('done', shape, id, Math.round((Date.now() - t) / 1000) + 's');
  }
}
