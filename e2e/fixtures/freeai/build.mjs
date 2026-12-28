// Bundles the Free AI panel + Email kit + the real SmartSales llm worker for the Playwright harness (esbuild only).
import { build } from 'esbuild'
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../../..')
const out = path.join(here, 'dist')
mkdirSync(out, { recursive: true })
const atAlias = {
  name: 'at-alias',
  setup(b) {
    b.onResolve({ filter: /^@\// }, (a) => {
      const base = path.join(root, 'src', a.path.slice(2))
      const hit = ['.ts', '.tsx', '.js', '/index.ts'].map((e) => base + e).find((f) => existsSync(f))
      return hit ? { path: hit } : undefined
    })
  },
}
await build({
  entryPoints: { harness: path.join(here, 'harness.tsx'), 'llm.worker': path.join(root, 'src/lib/smartsales/browserAI/llm.worker.ts') },
  outdir: out, bundle: true, format: 'esm', platform: 'browser', target: 'es2022', logLevel: 'warning', plugins: [atAlias], jsx: 'automatic',
  alias: { 'onnxruntime-node': path.join(root, 'scripts/empty-module.js') },
  // the email compiler and sanitiser load on demand; jsdom is only the server path
  external: ['jsdom'],
  define: { 'process.env.NODE_ENV': '"production"' },
})
const tfDist = path.join(root, 'node_modules/@huggingface/transformers/dist')
for (const f of ['ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm']) if (existsSync(path.join(tfDist, f))) copyFileSync(path.join(tfDist, f), path.join(out, f))
copyFileSync(path.join(here, 'index.html'), path.join(out, 'index.html'))
console.log('built', out)
