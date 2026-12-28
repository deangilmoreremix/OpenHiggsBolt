#!/usr/bin/env node
// Keeps the personalization feature list honest.
//   1. Gives every feature in FEATURE_MANIFEST.json a `verification` level, read from its own statusNote.
//   2. Recomputes the manifest summary from the features, so the counts cannot drift from the list.
//   3. Rewrites the Status column of docs/personalization/FEATURE_MATRIX.md and adds a Verification column.
// A feature only reads `production-verified` if someone set that by hand after a real run; this script never sets it.
// Usage: node scripts/sync-feature-verification.mjs [--check]   (--check exits 1 if anything would change, writes nothing)
import fs from 'node:fs';

const MANIFEST = 'docs/marketing/personalization/FEATURE_MANIFEST.json';
const MATRIX = 'docs/personalization/FEATURE_MATRIX.md';
const check = process.argv.includes('--check');

/** From weakest to strongest. `production-verified` is only ever set by hand. */
export const LEVELS = ['existing-not-reverified', 'built', 'unit-tested', 'production-verified'];

export function levelOf(feature) {
  if (feature.verification === 'production-verified') return 'production-verified';
  const note = String(feature.statusNote || '');
  if (/unit[- ]test|fixture-tested|unit tests/i.test(note)) return 'unit-tested';
  if (/^Existing feature already on main/i.test(note)) return 'existing-not-reverified';
  return 'built';
}

const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
const count = (fn) => manifest.features.filter(fn).length;
for (const f of manifest.features) f.verification = levelOf(f);
const by = Object.fromEntries(LEVELS.map((l) => [l, count((f) => f.verification === l)]));
manifest.summary = {
  totalFeatures: manifest.features.length,
  implemented: manifest.features.length,
  productionVerified: by['production-verified'],
  unitTested: by['unit-tested'],
  builtNotTested: by.built,
  existingNotReverified: by['existing-not-reverified'],
  aiCreditsRequired: count((f) => f.aiCreditsRequired),
  serverProcessingRequired: count((f) => f.serverProcessingRequired),
  // Inclusive: a feature offered in both modes counts under each, and again under bothModes.
  simpleMode: count((f) => f.modes.includes('simple')),
  advancedMode: count((f) => f.modes.includes('advanced')),
  bothModes: count((f) => f.modes.includes('simple') && f.modes.includes('advanced')),
};
manifest.statusPolicy =
  "'implemented' means the code exists. `verification` says how far it has been checked: existing-not-reverified (already on main, not re-checked by this work), " +
  'built (code exists, no test recorded in its note), unit-tested (automated tests pass), production-verified (run on the deployed app or worker; set by hand only). ' +
  `Right now ${by['production-verified']} features are production-verified. See statusNote for what each one was and was not checked against.`;
// The file has always been written with non-ASCII as \uXXXX escapes; keep that so the diff is only what changed.
const manifestText = JSON.stringify(manifest, null, 2).replace(/[\u0080-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`) + '\n';

const byId = new Map(manifest.features.map((f) => [f.id, f]));
const lines = fs.readFileSync(MATRIX, 'utf8').split('\n');
const out = lines.map((line) => {
  if (/^\| ID \| Feature \|/.test(line)) return '| ID | Feature | Modes | AI Credits | Processing | Status | Verification | Source |';
  if (/^\|[-| ]+\|$/.test(line) && line.split('|').length >= 8) return '|----|---------|-------|------------|------------|--------|--------------|--------|';
  const cells = line.split('|').map((c) => c.trim());
  const f = cells.length >= 9 ? byId.get(cells[1]) : undefined;
  if (!f) return line;
  // Rows have 7 cells before this script adds Verification, 8 after it.
  const [, id, name, modes, credits, processing] = cells;
  const source = cells.length === 9 ? cells[7] : cells[8];
  return `| ${id} | ${name} | ${modes} | ${credits} | ${processing} | implemented | ${f.verification} | ${source} |`;
});
const seen = new Set(out.map((l) => l.split('|')[1]?.trim()));
const missing = manifest.features.filter((f) => !seen.has(f.id));
const row = (f) => {
  const modes = f.modes.length > 1 ? 'both' : f.modes[0];
  return `| ${f.id} | ${f.name} | ${modes} | ${f.aiCreditsRequired ? 'Yes' : 'No'} | ${f.serverProcessingRequired ? 'Server' : 'Browser'} | implemented | ${f.verification} | ${f.sourceFiles?.[0] ?? ''} |`;
};
if (missing.length) {
  let last = -1;
  out.forEach((l, i) => { if (/^\| [a-z0-9-]+ \| /.test(l) && l.split('|').length >= 9) last = i; });
  out.splice(last + 1, 0, ...missing.map(row));
}
const matrixText = out.join('\n')
  .replace(/- \*\*Status:\*\*[^\n]*/, '- **Status:** `implemented` = the code exists')
  .replace(/(- \*\*Status:\*\*[^\n]*\n)(?!- \*\*Verification)/, '$1- **Verification:** `existing-not-reverified` | `built` | `unit-tested` | `production-verified`. Only `production-verified` has been run on the deployed app or worker; see `statusNote` in `FEATURE_MANIFEST.json`.\n');

const changed = manifestText !== fs.readFileSync(MANIFEST, 'utf8') || matrixText !== fs.readFileSync(MATRIX, 'utf8');
if (check) {
  if (changed) { console.error('Feature verification is out of date: run node scripts/sync-feature-verification.mjs'); process.exit(1); }
  console.log('feature verification up to date');
} else {
  fs.writeFileSync(MANIFEST, manifestText);
  fs.writeFileSync(MATRIX, matrixText);
  console.log(JSON.stringify(manifest.summary));
}
