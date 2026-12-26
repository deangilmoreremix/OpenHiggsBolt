// Node ESM loader hook so the bulk benchmark can import app modules that pull in a .jsx file (compiled with sucrase, as a test runner would).
import { readFile } from 'node:fs/promises'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const { transform } = createRequire(import.meta.url)('sucrase');
export async function load(url, ctx, next) {
  if (/\.(css|svg|png|jpe?g|webp|woff2?)(\?.*)?$/.test(url)) return { format: 'module', shortCircuit: true, source: 'export default "";' };
  if (!url.endsWith('.jsx')) return next(url, ctx);
  const src = await readFile(fileURLToPath(url), 'utf8');
  return { format: 'module', shortCircuit: true, source: transform(src, { transforms: ['jsx'], jsxRuntime: 'automatic', production: true }).code };
}

// bundler-style resolution: extensionless relative imports and directory index files
import { existsSync, statSync } from 'node:fs'; import { pathToFileURL } from 'node:url';
export async function resolve(spec, ctx, next) {
  try { return await next(spec, ctx); } catch (e) {
    if (!/^\.{1,2}\//.test(spec) || !ctx.parentURL) throw e;
    const base = fileURLToPath(new URL(spec, ctx.parentURL));
    for (const ext of ['.js', '.jsx', '.mjs', '.ts', '.tsx', '/index.js', '/index.jsx', '/index.ts']) { const f = base + ext; if (existsSync(f) && statSync(f).isFile()) return { url: pathToFileURL(f).href, shortCircuit: true }; }
    throw e;
  }
}
