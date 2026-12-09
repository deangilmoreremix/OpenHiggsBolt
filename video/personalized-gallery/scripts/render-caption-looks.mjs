// Renders every caption look to out/caps/<id>.mp4 (960x540) and a poster, then you encode with scripts/encode-caption-looks.sh.
// Usage: node scripts/render-caption-looks.mjs [id ...]   (FORCE=1 to redo; BROWSER=/path/to/chromium)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const bundle = process.env.BUNDLE ?? 'out/bundle-caps';
const browser = process.env.BROWSER ? ['--browser-executable', process.env.BROWSER] : [];
// ids come from the app's registry through the manifest bundle, so the list cannot drift
const ids = process.argv.slice(2).length
  ? process.argv.slice(2)
  : JSON.parse(execFileSync('node', ['out/list-caption-looks.cjs'], { encoding: 'utf8' }));
mkdirSync('out/caps', { recursive: true });
if (!existsSync(bundle)) execFileSync('npx', ['remotion', 'bundle', 'src/index.ts', '--out-dir', bundle], { stdio: 'inherit' });
for (const id of ids) {
  const out = `out/caps/${id}.mp4`;
  if (existsSync(out) && !process.env.FORCE) { console.log('skip', id); continue; }
  const t = Date.now();
  execFileSync('npx', ['remotion', 'render', bundle, `caption-${id}`, out, '--scale=0.5', '--crf=26', '--log=error', ...browser], { stdio: 'ignore' });
  console.log('done', id, Math.round((Date.now() - t) / 1000) + 's');
}
