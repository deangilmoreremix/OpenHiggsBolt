// Renders every scene and transition design to out/designs/<id>.mp4 (960x540); encode-design-looks.sh turns them into the landing page files.
// Usage: node scripts/render-design-looks.mjs [id ...]   (FORCE=1 to redo; BROWSER=/path/to/chromium; BUNDLE=out/bundle-designs)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';

const bundle = process.env.BUNDLE ?? 'out/bundle-designs';
const browser = process.env.BROWSER ? ['--browser-executable', process.env.BROWSER] : [];
// ids come from the app's registry through scripts/list-design-looks.ts, so the list cannot drift
const ids = process.argv.slice(2).length
  ? process.argv.slice(2)
  : JSON.parse(execFileSync('node', ['out/list-design-looks.cjs'], { encoding: 'utf8' }));
mkdirSync('out/designs', { recursive: true });
if (!existsSync(bundle)) execFileSync('npx', ['remotion', 'bundle', 'src/index.ts', '--out-dir', bundle], { stdio: 'inherit' });
for (const id of ids) {
  const out = `out/designs/${id}.mp4`;
  if (existsSync(out) && !process.env.FORCE) { console.log('skip', id); continue; }
  const t = Date.now();
  try {
    execFileSync('npx', ['remotion', 'render', bundle, `design-${id}`, out, '--scale=0.5', '--crf=26', '--log=error', ...browser], { stdio: 'ignore' });
    console.log('done', id, Math.round((Date.now() - t) / 1000) + 's');
  } catch {
    console.log('FAILED', id);
  }
}
console.log('DESIGNS-DONE');
