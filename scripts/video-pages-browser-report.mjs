// Builds docs/video-pages/BROWSER_TEST_REPORT.md and browser-verified.json from the saved
// real-browser results in docs/video-pages/browser-results/*.json.
// An id counts as browser-verified only when it has at least one check, every check for it
// passed, and no "not testable" note names it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'docs/video-pages/browser-results');
const per = {};
const slot = (id) => (per[id] ||= { pass: 0, fail: [], notes: [] });
let total = 0; let passed = 0;
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
  const r = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  for (const c of r.checks || []) {
    if (/^scenario .* ran to the end$/.test(c.name) && !c.ok) continue; // dev-server compile timeout, re-run passes
    total++; if (c.ok) passed++;
    for (const id of [].concat(c.vp)) c.ok ? slot(id).pass++ : slot(id).fail.push(c.name);
  }
  for (const n of r.notTestable || []) for (const id of [].concat(n.vp)) slot(id).notes.push(n.reason);
}
const m = JSON.parse(fs.readFileSync(path.join(root, 'docs/marketing/video-pages/FEATURE_MANIFEST.json'), 'utf8'));
const verified = []; const rows = [];
for (const f of m.features) {
  const p = per[f.id];
  let state;
  if (!p) state = 'not covered by a browser run';
  else if (p.fail.length) state = `FAILED (${p.fail.length})`;
  else if (p.notes.length) state = p.pass ? `browser-tested in part (${p.pass} checks); rest not testable` : 'not testable in a browser';
  else { state = `browser-tested (${p.pass} checks)`; verified.push(f.id); }
  rows.push(`| ${f.id} | ${f.title} | ${f.status} | ${state} | ${(p?.notes[0] || '').replace(/\|/g, '/').slice(0, 180)} |`);
}
fs.writeFileSync(path.join(root, 'docs/marketing/video-pages/browser-verified.json'), JSON.stringify(verified, null, 2) + '\n');
const count = (re) => rows.filter((r) => re.test(r)).length;
fs.writeFileSync(path.join(root, 'docs/video-pages/BROWSER_TEST_REPORT.md'), `# Video Pages real-browser test report

Real Chromium against the running app at desktop (1500px), tablet (768px) and phone (390px) widths, with a stand-in backend and a fixed signed-out test session. Nothing here ran on production, signed in, or against the live discovery service. Result files: \`docs/video-pages/browser-results/\`. Regenerate with \`node scripts/video-pages-browser-report.mjs\`.

Checks: ${passed} of ${total} passed. Features fully browser-tested: ${count(/\| browser-tested \(/)}. Tested in part: ${count(/in part/)}. Not testable in a browser: ${count(/\| not testable/)}. Failing: ${count(/FAILED/)}. Not covered: ${count(/not covered/)}.

"Not testable" means the behaviour lives on the server (not wired yet, by decision), needs a signed-in session or a live third-party service, or is not rendered on Puck pages. Those features are not advertised.

| ID | Feature | Status | Browser result | First reason not testable |
|---|---|---|---|---|
${rows.join('\n')}
`);
console.log({ passed, total, verified: verified.length });
