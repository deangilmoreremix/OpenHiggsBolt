// Copies the ONNX Runtime web files (the same version transformers.js and kokoro-js load) into public/smartsales-ort/<version>/ so the
// SmartSales browser AI loads them from this origin instead of cdn.jsdelivr.net. The output is git-ignored (about 32 MB).
// The folder name carries the runtime version, so netlify.toml can serve it with a one-year immutable cache: a runtime upgrade
// changes the URL, it never mixes an old .mjs with a new .wasm.
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const from = path.join(root, 'node_modules/onnxruntime-web/dist');
const base = path.join(root, 'public/smartsales-ort');
const files = ['ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'];

/** Same value next.config.mjs exposes as NEXT_PUBLIC_SMARTSALES_ORT_VERSION (null when the package is missing). */
export function ortVersion(rootDir = root) {
  try { return JSON.parse(readFileSync(path.join(rootDir, 'node_modules/onnxruntime-web/package.json'), 'utf8')).version || null; } catch { return null; }
}

if (import.meta.url === new URL(process.argv[1], 'file://').href) {
  const version = ortVersion();
  if (!existsSync(from) || !version) {
    console.warn('copy-smartsales-ort: onnxruntime-web is not installed; SmartSales will fall back to the CDN.');
    process.exit(0);
  }
  rmSync(base, { recursive: true, force: true }); // drop older versions and the old flat layout
  const to = path.join(base, version);
  mkdirSync(to, { recursive: true });
  for (const f of files) copyFileSync(path.join(from, f), path.join(to, f));
  console.log(`copy-smartsales-ort: ${files.length} files -> public/smartsales-ort/${version}/`);
}
