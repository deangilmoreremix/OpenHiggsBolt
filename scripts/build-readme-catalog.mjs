#!/usr/bin/env node
// Keeps README.md in step with the studios and features the app actually ships.
//
// Source of truth:
//   - src/data/studioKnowledgeBase.json   every studio: name, route, description, key features
//   - components/StandaloneShell.js TABS  the studio tab bar (order, and a coverage check)
//   - docs/features/README.md             the generated feature registry (one page per feature)
//
// ONLY what is in the menus is documented: the studio tab bar (TABS) plus the header controls listed in
// HEADER_ENTRIES, and the pages that live inside a menu studio (INSIDE). A studio that is started but not
// in the tab bar (for example a knowledge-base entry nothing links to) is left out until it is added there.
//
// Rewrites two blocks of README.md (between the marker comments):
//   <!-- STUDIO-CATALOG:START --> ... <!-- STUDIO-CATALOG:END -->
//   <!-- FEATURE-REGISTRY:START --> ... <!-- FEATURE-REGISTRY:END -->
// and fails (--check: writes nothing, exits 1) when
//   - README.md is out of date, or
//   - a studio tab has neither a knowledge-base entry nor an entry in TAB_ONLY below, or
//   - an app/ page route is neither named in README.md nor listed in NOT_IN_MENUS_ROUTES below, or
//   - an apps/ folder is neither named in README.md nor listed in NOT_IN_MENUS_APPS below.
//
// Usage: node scripts/build-readme-catalog.mjs [--check]
// Run `node scripts/build-feature-index.mjs` first when you added a docs/features page.
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const check = process.argv.includes('--check');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

// Studio tabs that have no studioKnowledgeBase.json entry yet. Add the knowledge-base entry
// and delete the row here when you can; until then the row keeps the README honest.
const TAB_ONLY = {
  'media-hub': { name: 'Smartvid Downloader', route: '/studio/media-hub', summary: 'Download videos and audio from links, with transcripts, AI summaries and subscriptions. A vendored web edition of VidBee (see apps/smartvid/UPSTREAM.md).' },
};

// Menu entries that are not tabs: header buttons/links of the studio shell.
const HEADER_ENTRIES = ['video-pages']; // the "Video Pages" button in the top bar
// Pages that live inside a menu studio (opened from it), shown under it in the table.
const INSIDE = { 'photo-studio': 'brand-studio' }; // linked from the Brand Studio's own navigation
// app/ routes that no menu leads to, or that are not apps (auth, redirects, error pages). Not documented.
const NOT_IN_MENUS_ROUTES = {
  'sign-in': 'authentication', 'sign-up': 'authentication', 'forgot-password': 'authentication', account: 'authentication (profile)',
  'env-error': 'error page', assistant: 'redirects to /studio',
  'personalization-demo': 'no menu or page links to it (test entry point)',
  demo: 'landing-page demos; not in the studio menus',
};
// apps/ folders that no menu entry loads. Remove a row when a menu entry starts using the app.
const NOT_IN_MENUS_APPS = {
  cutai: 'nothing in the app loads it (started, run by hand with `npm run cutai:dev`)',
};

const cell = (s) => String(s ?? '').replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim();
const clip = (s, n) => { const t = cell(s); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };
const firstSentences = (s, n) => {
  const t = cell(s);
  const parts = t.match(/[^.!?]+[.!?]+(?=\s|$)/g) || [t];
  let out = '';
  for (const p of parts) { if ((out + p).length > n) break; out += `${out ? ' ' : ''}${p.trim()}`; }
  return out || clip(t, n);
};

// ---- studios ----
const kb = JSON.parse(read('src/data/studioKnowledgeBase.json')).studios;
const kbById = new Map(kb.map((s) => [s.id, s]));
const shell = read('components/StandaloneShell.js');
const tabsBlock = shell.match(/const TABS = \[([\s\S]*?)\];/);
const tabIds = tabsBlock ? [...tabsBlock[1].matchAll(/\{\s*id:\s*'([\w-]+)'/g)].map((m) => m[1]) : [];

const problems = [];
if (!tabIds.length) problems.push('components/StandaloneShell.js: could not read the TABS list');

const studios = [];
const fromKb = (id, s, inside) => ({ id, name: s.name, route: s.route, summary: s.shortDescription, features: s.keyFeatures || [], inside });
for (const id of [...tabIds, ...HEADER_ENTRIES]) {
  const s = kbById.get(id);
  if (s) studios.push(fromKb(id, s, false));
  else if (TAB_ONLY[id]) studios.push({ id, ...TAB_ONLY[id], features: [], inside: false });
  else problems.push(`menu entry "${id}" has no entry in src/data/studioKnowledgeBase.json (add one, or add it to TAB_ONLY in scripts/build-readme-catalog.mjs)`);
  for (const [child, parent] of Object.entries(INSIDE)) {
    if (parent === id && kbById.get(child)) studios.push(fromKb(child, kbById.get(child), true));
  }
}
const studioCount = studios.filter((s) => !s.inside).length;
const insideCount = studios.length - studioCount;

function studioBlock() {
  const out = [
    `**${studioCount} studios in the menus${insideCount ? `, plus ${insideCount} page${insideCount > 1 ? 's' : ''} inside them` : ''}**, all powered by the shared \`packages/studio\` library and 200+ Muapi models. Studios open at \`/studio/<id>\`; Brand Studio opens its own page. Only what is in the studio tab bar and header is listed.`,
    '',
    '_This block is generated by `npm run docs:readme` from the studio tab bar (`components/StandaloneShell.js`) and `src/data/studioKnowledgeBase.json`. Do not edit it by hand: update the knowledge-base entry (or add a `docs/features/` page) and re-run the script._',
    '',
    '| Studio | Route | What it does |',
    '| :--- | :--- | :--- |',
  ];
  for (const s of studios) out.push(`| ${s.inside ? '↳ ' : ''}**${cell(s.name)}** | \`${s.route}\` | ${firstSentences(s.summary, 260)} |`);
  out.push('', '<details>', '<summary><b>Every studio\'s key features</b></summary>', '');
  for (const s of studios) {
    if (!s.features.length) continue;
    out.push(`#### ${cell(s.name)} (\`${s.route}\`)`, '');
    for (const f of s.features) out.push(`- ${clip(f, 320)}`);
    out.push('');
  }
  out.push('</details>');
  return out.join('\n');
}

// ---- feature registry ----
function registryBlock() {
  const reg = read('docs/features/README.md');
  // Only finished features: planned and deprecated pages stay in docs/features but are not listed in the README.
  const rows = reg.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| Feature ') && !l.startsWith('|---'))
    .filter((l) => !/\|\s*(planned|deprecated)\s*\|/.test(l));
  const out = [
    `**${rows.length} live features** (one page each in [docs/features](docs/features/README.md)). Add a page for every new user-facing feature (see \`AGENTS.md\`).`,
    '',
    '| Feature | Area | Status | Where in app | Added | Details |',
    '|---|---|---|---|---|---|',
    ...rows.map((l) => l.replace(/\]\(([^)]+)\)/, '](docs/features/$1)')),
  ];
  return out.join('\n');
}

function withBlock(text, name, body) {
  const start = `<!-- ${name}:START -->`;
  const end = `<!-- ${name}:END -->`;
  const a = text.indexOf(start);
  const b = text.indexOf(end);
  if (a === -1 || b === -1 || b < a) throw new Error(`README.md: missing ${start} / ${end} markers`);
  return `${text.slice(0, a + start.length)}\n${body}\n${text.slice(b)}`;
}

const readme = read('README.md');
const wanted = withBlock(withBlock(readme, 'STUDIO-CATALOG', studioBlock()), 'FEATURE-REGISTRY', registryBlock());

// ---- coverage: page routes and apps/ folders must be named in the README or deliberately left out ----
const wantedLower = wanted.toLowerCase();
const appTop = fs.readdirSync(path.join(root, 'app'), { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith('_') && !['api', 'actions'].includes(d.name))
  .map((d) => d.name.replace(/^\((.*)\)$/, '$1')); // route groups: (brand-studio) -> brand-studio
const groupChildren = fs.existsSync(path.join(root, 'app/(brand-studio)'))
  ? fs.readdirSync(path.join(root, 'app/(brand-studio)'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : [];
for (const name of [...appTop.filter((n) => n !== 'brand-studio'), ...groupChildren]) {
  if (!NOT_IN_MENUS_ROUTES[name] && !wantedLower.includes(`/${name.toLowerCase()}`)) problems.push(`page route /${name} (app/${name}) is not named in README.md and no menu is known to lead to it: add it to "Beyond the Studio Shell" if a menu links it, or to NOT_IN_MENUS_ROUTES in scripts/build-readme-catalog.mjs`);
}
for (const d of fs.readdirSync(path.join(root, 'apps'), { withFileTypes: true })) {
  if (d.isDirectory() && !wanted.includes(`apps/${d.name}`) && !NOT_IN_MENUS_APPS[d.name]) problems.push(`apps/${d.name} is not in README.md: add it to "Bundled apps" if a menu entry loads it, or to NOT_IN_MENUS_APPS in scripts/build-readme-catalog.mjs`);
}

if (wanted !== readme) {
  if (check) problems.push('README.md is out of date: run `npm run docs:readme`');
  else { fs.writeFileSync(path.join(root, 'README.md'), wanted); console.log('[docs:readme] wrote README.md'); }
}
if (problems.length) {
  console.error(`[docs:readme] ${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`[docs:readme] ${check ? 'up to date' : 'done'} (${studioCount} studios + ${insideCount} inside, ${wanted.split('\n').filter((l) => /^\| .*\]\(docs\/features\//.test(l)).length} feature pages)`);
