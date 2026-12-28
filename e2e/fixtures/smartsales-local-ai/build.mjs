// Bundles the real SmartSales browser-AI modules (client + the three workers) for the Playwright harness page.
// No Next/vite: esbuild only. ORT wasm files are copied next to the bundle so no CDN is contacted.
import { build } from 'esbuild';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const out = path.join(here, 'dist');
mkdirSync(out, { recursive: true });

// resolves the app's "@/..." imports to src/ (the only alias the browserAI modules use)
const atAlias = {
  name: 'at-alias',
  setup(b) {
    b.onResolve({ filter: /^@\// }, (a) => {
      const base = path.join(root, 'src', a.path.slice(2));
      const hit = ['.ts', '.tsx', '.js', '/index.ts'].map((e) => base + e).find((f) => existsSync(f));
      return hit ? { path: hit } : undefined;
    });
  },
};

export async function buildHarness() {
  await build({
    entryPoints: {
      harness: path.join(here, 'harness.ts'),
      'llm.worker': path.join(root, 'src/lib/smartsales/browserAI/llm.worker.ts'),
      'kokoro.worker': path.join(root, 'src/lib/smartsales/browserAI/kokoro.worker.ts'),
      'whisper.worker': path.join(root, 'src/lib/smartsales/browserAI/whisper.worker.ts'),
      mic: path.join(here, 'mic-harness.tsx'),
    },
    outdir: out,
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    logLevel: 'warning',
    plugins: [atAlias],
    // kokoro-js' default build imports node's path/fs; the web build is self-contained
    alias: { 'kokoro-js': path.join(root, 'node_modules/kokoro-js/dist/kokoro.web.js'), 'onnxruntime-node': path.join(root, 'scripts/empty-module.js') },
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const tfDist = path.join(root, 'node_modules/@huggingface/transformers/dist');
  for (const f of ['ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm']) copyFileSync(path.join(tfDist, f), path.join(out, f));
  for (const f of ['index.html', 'mic.html']) copyFileSync(path.join(here, f), path.join(out, f));
  return out;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) buildHarness().then((o) => console.log('built', o));
