#!/usr/bin/env node
/**
 * Keeps apps/video-outreach/src (the Video Outreach studio bundled into this host) in step with the
 * remix-new-editor sources it was copied from, so the studio can never silently run an outdated or partial copy.
 *
 *   node scripts/sync-video-outreach.mjs check  [--remix <dir>] [--strict]   report drift (exit 1 on drift)
 *   node scripts/sync-video-outreach.mjs write  [--remix <dir>]              copy every mirror tree from remix, then re-lock
 *   node scripts/sync-video-outreach.mjs accept [--remix <dir>]              record the current state as reviewed (after an intentional host change)
 *
 * remix dir: --remix, else $REMIX_EDITOR_DIR, else ../remix-new-editor (the folder that holds `src/`).
 *
 * Two kinds of copied file (apps/video-outreach/sync.config.json):
 *   mirror trees   whole folders that must be byte-identical to remix. Drift fails the check; `write` repairs it. A folder copied
 *                  file-by-file is how designs/, extensions/ and siteDesigns/ went missing (their `import.meta.glob` matched nothing).
 *   host-owned     single files this repo deliberately changed. They are locked to the remix hash they were last reviewed against:
 *                  when remix changes such a file the check fails until someone merges it and runs `accept`.
 * Without a remix checkout (Netlify builds) the check only verifies the lock file and the mirror-tree list, and exits 0
 * unless --strict is given.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..');
const studio = path.join(repo, 'apps/video-outreach');
const studioSrc = path.join(studio, 'src');
const configPath = path.join(studio, 'sync.config.json');
const lockPath = path.join(studio, 'sync.lock.json');

const args = process.argv.slice(2);
const cmd = ['check', 'write', 'accept'].includes(args[0]) ? args[0] : 'check';
const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : ''; };
const strict = args.includes('--strict');
const remixRoot = path.resolve(flag('--remix') || process.env.REMIX_EDITOR_DIR || path.join(repo, '..', 'remix-new-editor'));
const remixSrc = path.join(remixRoot, 'src');

const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const isTest = (rel) => /(^|\/)__tests__\//.test(rel) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(rel);
const sha = (file) => crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex');
const walk = (dir, base = dir) => {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p, base) : [path.relative(base, p).split(path.sep).join('/')];
  });
};
const readLock = () => (fs.existsSync(lockPath) ? JSON.parse(fs.readFileSync(lockPath, 'utf8')) : { hostOwned: {} });

const problems = [];
const note = (msg) => problems.push(msg);

if (!fs.existsSync(remixSrc)) {
  const lock = readLock();
  const missingOwned = Object.keys(config.hostOwned).filter((f) => !lock.hostOwned?.[f]);
  if (missingOwned.length) note(`sync.lock.json has no entry for host-owned file(s): ${missingOwned.join(', ')}`);
  for (const f of Object.keys(config.hostOwned)) if (!fs.existsSync(path.join(studioSrc, f))) note(`host-owned file is missing from the studio: ${f}`);
  for (const t of config.mirrorTrees) if (!walk(path.join(studioSrc, t)).length) note(`mirror tree is empty or missing: src/${t}`);
  for (const t of config.mirrorRootTrees || []) if (!walk(path.join(studio, t)).length) note(`mirror tree is empty or missing: ${t}`);
  if (cmd !== 'check') { console.error(`remix-new-editor not found at ${remixRoot}. Pass --remix <dir> or set REMIX_EDITOR_DIR.`); process.exit(2); }
  if (problems.length) { console.error(problems.map((p) => `✗ ${p}`).join('\n')); process.exit(1); }
  console.log(`sync check: remix-new-editor not found at ${remixRoot}; verified the lock file and mirror trees only.`);
  process.exit(strict ? 2 : 0);
}

// 1. mirror trees: remix is the truth.
// `mirrorTrees` live under src/ in both projects; `mirrorRootTrees` (the page designs' CSS, pulled in by import.meta.glob from
// outside src/) live at the project root: remix-new-editor/<tree> and apps/video-outreach/<tree>.
const TREES = [
  ...config.mirrorTrees.map((t) => ({ label: `src/${t}`, from: path.join(remixSrc, t), to: path.join(studioSrc, t) })),
  ...(config.mirrorRootTrees || []).map((t) => ({ label: t, from: path.join(remixRoot, t), to: path.join(studio, t) })),
];
const listTree = (dir) => walk(dir).filter((f) => !isTest(f));
let copied = 0;
for (const tree of TREES) {
  const want = listTree(tree.from);
  const have = new Set(listTree(tree.to));
  for (const rel of want) {
    const from = path.join(tree.from, rel);
    const to = path.join(tree.to, rel);
    const same = fs.existsSync(to) && sha(from) === sha(to);
    if (same) continue;
    if (cmd === 'write') { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); copied += 1; }
    else note(`${fs.existsSync(to) ? 'differs from remix' : 'missing'}: ${tree.label}/${rel}`);
  }
  if (cmd !== 'write') for (const rel of have) if (!want.includes(rel)) note(`not in remix (stale or invented): ${tree.label}/${rel}`);
}


// 1b. import closure: a mirrored file may import something the studio never had (e.g. client.js -> ../notifications/index.js).
// Every relative import of a studio source file that does not resolve is pulled from remix (byte-identical) and recorded in the lock.
const EXTS = ['', '.js', '.jsx', '.ts', '.tsx', '.mjs', '.json', '.css', '/index.js', '/index.jsx', '/index.ts', '/index.tsx'];
const resolveIn = (root, fromFile, spec) => {
  const base = path.resolve(path.dirname(fromFile), spec);
  for (const e of EXTS) { const f = base + e; if (fs.existsSync(f) && fs.statSync(f).isFile()) return f; }
  // TypeScript ESM style: './types.js' names './types.ts'
  const ts = base.replace(/\.js$/, '');
  if (ts !== base) for (const e of ['.ts', '.tsx']) { const f = ts + e; if (fs.existsSync(f) && fs.statSync(f).isFile()) return f; }
  return null;
};
const IMPORT_RE = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)(['"])(\.{1,2}\/[^'"\n]+?)\1/g;
const SOURCE_RE = /\.(?:[cm]?[jt]sx?)$/;
const pulled = new Set(readLock().pulled || []);
for (let round = 0; round < 20; round += 1) {
  let added = 0;
  for (const rel of walk(studioSrc).filter((f) => SOURCE_RE.test(f) && !isTest(f))) {
    const file = path.join(studioSrc, rel);
    const text = fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(IMPORT_RE)) {
      const spec = m[2].split('?')[0];
      if (resolveIn(studioSrc, file, spec)) continue;
      // the same specifier from the same place in remix
      const upstream = resolveIn(remixSrc, path.join(remixSrc, rel), spec);
      if (!upstream || !upstream.startsWith(remixSrc)) continue; // in neither project (or outside src/): the Vite build reports it if it is really used
      const target = path.join(studioSrc, path.relative(remixSrc, upstream));
      if (cmd === 'write') { fs.mkdirSync(path.dirname(target), { recursive: true }); fs.copyFileSync(upstream, target); pulled.add(path.relative(studioSrc, target).split(path.sep).join('/')); added += 1; copied += 1; }
      else note(`imported file missing from the studio (in remix): ${path.relative(studioSrc, target)}  <- ${rel}`);
    }
  }
  if (!added) break;
}
for (const rel of pulled) {
  const from = path.join(remixSrc, rel); const to = path.join(studioSrc, rel);
  if (cmd === 'check' && fs.existsSync(from) && (!fs.existsSync(to) || sha(from) !== sha(to))) note(`pulled dependency differs from remix: ${rel}`);
}

// 2. host-owned files: locked to the remix version they were reviewed against.
const lock = readLock();
const nextLock = { note: 'Written by scripts/sync-video-outreach.mjs. Do not edit by hand.', pulled: [...pulled].sort(), hostOwned: {} };
for (const [rel, why] of Object.entries(config.hostOwned)) {
  const ohb = path.join(studioSrc, rel);
  const upstream = path.join(remixSrc, rel);
  if (!fs.existsSync(ohb)) { note(`host-owned file is missing from the studio: ${rel}`); continue; }
  const ohbSha = sha(ohb);
  const upstreamSha = fs.existsSync(upstream) ? sha(upstream) : null;
  nextLock.hostOwned[rel] = { remix: upstreamSha, studio: ohbSha };
  const seen = lock.hostOwned?.[rel];
  if (!seen) { if (cmd === 'check') note(`host-owned file is not locked yet (run accept): ${rel}`); continue; }
  if (cmd === 'check') {
    if (seen.remix !== upstreamSha) note(`remix changed since this host-owned file was reviewed: ${rel}  (${why}) -> merge the upstream change, then run accept`);
    else if (seen.studio !== ohbSha) note(`host-owned file changed without a review: ${rel}  -> run accept once it is right`);
  }
}
// 3. the lock must not keep entries for files that are no longer host-owned.
for (const rel of Object.keys(lock.hostOwned || {})) if (!config.hostOwned[rel] && cmd === 'check') note(`lock entry for a file that is not in sync.config.json hostOwned: ${rel}`);

if (cmd === 'write' || cmd === 'accept') {
  fs.writeFileSync(lockPath, `${JSON.stringify(nextLock, null, 2)}\n`);
  console.log(`${cmd}: ${copied} file(s) copied from remix, ${Object.keys(nextLock.hostOwned).length} host-owned file(s) locked.`);
  process.exit(0);
}
if (problems.length) {
  console.error(`Video Outreach studio is out of step with remix-new-editor (${problems.length}):\n${problems.slice(0, 80).map((p) => `  ✗ ${p}`).join('\n')}${problems.length > 80 ? `\n  … ${problems.length - 80} more` : ''}\n\nFix: node scripts/sync-video-outreach.mjs write --remix ${remixRoot}   (mirror trees)\n     node scripts/sync-video-outreach.mjs accept  --remix ${remixRoot}   (after reviewing host-owned files)`);
  process.exit(1);
}
console.log(`sync check: ${TREES.length} mirror trees identical to remix; ${Object.keys(config.hostOwned).length} host-owned files reviewed.`);
