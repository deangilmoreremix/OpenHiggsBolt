// Copies the ONNX Runtime web files (the same version transformers.js and kokoro-js load) into public/smartsales-ort/ so the
// SmartSales browser AI loads them from this origin instead of cdn.jsdelivr.net. The output is git-ignored (about 32 MB).
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const from = path.join(root, 'node_modules/onnxruntime-web/dist');
const to = path.join(root, 'public/smartsales-ort');
const files = ['ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'];

if (!existsSync(from)) {
  console.warn('copy-smartsales-ort: onnxruntime-web is not installed; SmartSales will fall back to the CDN.');
  process.exit(0);
}
mkdirSync(to, { recursive: true });
for (const f of files) copyFileSync(path.join(from, f), path.join(to, f));
console.log(`copy-smartsales-ort: ${files.length} files -> public/smartsales-ort/`);
