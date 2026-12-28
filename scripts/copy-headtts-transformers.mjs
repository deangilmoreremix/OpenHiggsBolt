// Puts the pinned @huggingface/transformers 4.3.1 browser bundle (dist/transformers.min.js) into public/vendor/headtts/transformers-4.3.1/ so HeadTTS
// loads it from this origin instead of cdn.jsdelivr.net. The file is git-ignored (a 586 KB minified bundle); it is taken from the exact npm package
// version with `npm pack` (the registry checks the tarball integrity), and its size and SHA-256 must match the values in headRuntimeFiles.ts, which the
// browser checks again. The app's own dependency on transformers 3.x is not touched. Idempotent: a copy that already matches is kept (works offline).
// Runs from prebuild (production and Netlify builds) and predev.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
export const PACKAGE = '@huggingface/transformers@4.3.1';
export const TARGET = path.join(root, 'public/vendor/headtts/transformers-4.3.1/transformers.min.js');
export const EXPECTED = { bytes: 586230, sha256: '8d6716d9086f57c30a4bf367dba61b887593573c770c454465e8019b2703e743' };

const matches = (file) => { try { const b = readFileSync(file); return b.length === EXPECTED.bytes && createHash('sha256').update(b).digest('hex') === EXPECTED.sha256; } catch { return false; } };

export function copyHeadTransformers() {
  if (existsSync(TARGET) && matches(TARGET)) return TARGET;
  const tmp = mkdtempSync(path.join(tmpdir(), 'headtts-tf-'));
  try {
    const out = execFileSync('npm', ['pack', PACKAGE, '--silent', '--pack-destination', tmp], { encoding: 'utf8', cwd: tmp, shell: process.platform === 'win32' }).trim().split('\n').at(-1);
    execFileSync('tar', ['-xzf', path.join(tmp, out), '-C', tmp, 'package/dist/transformers.min.js']);
    const src = path.join(tmp, 'package/dist/transformers.min.js');
    if (!matches(src)) throw new Error(`copy-headtts-transformers: ${PACKAGE} dist/transformers.min.js does not match the pinned size/SHA-256 (${EXPECTED.bytes} bytes, ${EXPECTED.sha256}).`);
    mkdirSync(path.dirname(TARGET), { recursive: true });
    copyFileSync(src, TARGET);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
  return TARGET;
}

if (import.meta.url === new URL(process.argv[1], 'file://').href) console.log(`copy-headtts-transformers: -> ${path.relative(root, copyHeadTransformers())}`);
