#!/usr/bin/env node
/**
 * Disconnected-code finder for Video Pages. Static, regex based (no build): it is a triage aid, every line it prints
 * still needs a human decision (see docs/video-pages/DISCONNECTED_CODE_SWEEP.md).
 *
 *   node scripts/find-disconnected.mjs            human readable report
 *   node scripts/find-disconnected.mjs --json     machine readable
 *
 * Scope: src/apps/video-pages, src/lib/landingPages (incl. enhance/, server/, puck/), app/api/landing-pages, app/p.
 * Reports:
 *   unusedExports     exports no non-test file imports AND the file itself never uses (dead code candidates)
 *   testOnlyExports   exports only tests import and the file itself never uses (built, tested, never connected)
 *   exportKeywordOnly exports nobody imports but the file uses internally (the `export` keyword is the only dead part: low value)
 *   unimportedFiles   files nothing imports (Next entry files excluded)
 *   unrenderedComponents  exported components that are imported but never rendered as <Name ...>
 *   uncalledHooks     exported hooks that are imported but never called
 *   deadRoutes        API route methods with no caller in src/ app/ scripts/ (callers inside lib/landingPages/api.js count
 *                     only when the api.js function that makes the call is itself imported)
 *   missingRoutes     /api/... URLs used in scope that match no route file
 *   unreadConfigKeys  sanitizeConfig / sanitizeExtras keys that no public-page or editor code reads
 *   inertButtons      <button> / <Button> / role=button with no onClick, submit type, spread or href
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SCOPE = ['src/apps/video-pages', 'src/lib/landingPages', 'app/api/landing-pages', 'app/p'];
const SCAN_ROOTS = ['src', 'app', 'components', 'lib', 'hooks', 'scripts', 'netlify', 'middleware.js'];
const CODE = /\.(m?[jt]sx?|cjs)$/;
const isTest = (f) => /(^|\/)(__tests__|__mocks__)\//.test(f) || /^(tests|e2e|scripts\/e2e-video-pages)\//.test(f) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(f) || /\/harness-[^/]+\.tsx$/.test(f);
const isNextEntry = (f) => /^app\/.*\/(page|route|layout|not-found|loading|error|template|default)\.[jt]sx?$/.test(f) || /^app\/(page|layout)\.[jt]sx?$/.test(f);

const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');
function walk(p, out = []) {
  const abs = path.join(ROOT, p);
  if (!fs.existsSync(abs)) return out;
  const st = fs.statSync(abs);
  if (st.isFile()) { if (CODE.test(abs)) out.push(rel(abs)); return out; }
  for (const n of fs.readdirSync(abs)) {
    if (n === 'node_modules' || n === '.next' || n.startsWith('.')) continue;
    walk(path.posix.join(p, n), out);
  }
  return out;
}
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`\\])\/\/[^\n]*/g, (m, a) => a);

const allFiles = [...new Set(SCAN_ROOTS.flatMap((r) => walk(r)))];
const nonTest = allFiles.filter((f) => !isTest(f));
const testFiles = [...new Set([...allFiles.filter(isTest), ...walk('tests'), ...walk('e2e')])];
const inScope = (f) => SCOPE.some((s) => f === s || f.startsWith(`${s}/`));
const scoped = nonTest.filter(inScope);
const text = new Map();
for (const f of new Set([...allFiles, ...testFiles])) text.set(f, stripComments(read(f)));

// ---------------------------------------------------------------- import graph
const EXT = ['', '.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs'];
const fileSet = new Set([...allFiles, ...testFiles]);
function resolve(from, spec) {
  let bases = [];
  if (spec.startsWith('.')) bases = [path.posix.join(path.posix.dirname(from), spec)];
  else if (spec.startsWith('@/')) bases = [`src/${spec.slice(2)}`, spec.slice(2)];
  else return null;
  for (const b of bases) {
    const stem = b.replace(/\.(m?js|jsx)$/, '');
    for (const cand of [b, stem]) {
      for (const e of EXT) { if (fileSet.has(cand + e)) return cand + e; }
      for (const e of EXT.slice(1)) { if (fileSet.has(`${cand}/index${e}`)) return `${cand}/index${e}`; }
    }
  }
  return null;
}

/** imports: target file -> Map(exportName -> [{from, alias}]) ; '*' = namespace/dynamic/require use. */
function buildImports(files) {
  const map = new Map();
  const add = (target, name, from, alias) => {
    if (!map.has(target)) map.set(target, new Map());
    const m = map.get(target);
    if (!m.has(name)) m.set(name, []);
    m.get(name).push({ from, alias });
  };
  for (const f of files) {
    const s = text.get(f);
    for (const m of s.matchAll(/\b(?:import|export)\s+(type\s+)?([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g)) {
      const target = resolve(f, m[3]);
      if (!target) continue;
      let clause = m[2].trim();
      if (/^\*/.test(clause)) { add(target, '*', f, clause.replace(/^\*\s*(as\s+)?/, '')); continue; }
      const isExport = /^\s*export\b/.test(m[0]);
      const def = clause.match(/^([A-Za-z_$][\w$]*)\s*(,|$)/);
      if (def && !isExport) add(target, 'default', f, def[1]);
      const named = clause.match(/\{([\s\S]*)\}/);
      if (named) {
        for (const part of named[1].split(',')) {
          const p = part.trim().replace(/^type\s+/, '');
          if (!p) continue;
          const [orig, alias] = p.split(/\s+as\s+/).map((x) => x.trim());
          add(target, orig, f, alias || orig);
        }
      }
    }
    for (const m of s.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) { const t = resolve(f, m[1]); if (t) add(t, '*', f, ''); }
    for (const m of s.matchAll(/\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) { const t = resolve(f, m[1]); if (t) add(t, '*', f, ''); }
    for (const m of s.matchAll(/^\s*import\s+['"]([^'"]+)['"]/gm)) { const t = resolve(f, m[1]); if (t) add(t, '*', f, ''); }
  }
  return map;
}
const prodImports = buildImports(nonTest);
const testImports = buildImports(testFiles);

// ---------------------------------------------------------------- exports
function exportsOf(f) {
  const s = text.get(f);
  const out = [];
  for (const m of s.matchAll(/^export\s+(?:async\s+)?(function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)) out.push(m[2]);
  for (const m of s.matchAll(/^export\s*\{([^}]*)\}(?!\s*from)/gm)) {
    for (const part of m[1].split(',')) { const p = part.trim().replace(/^type\s+/, ''); if (!p) continue; out.push(p.split(/\s+as\s+/).pop().trim()); }
  }
  for (const m of s.matchAll(/^export\s*\{([^}]*)\}\s*from/gm)) {
    for (const part of m[1].split(',')) { const p = part.trim(); if (!p) continue; out.push(p.split(/\s+as\s+/).pop().trim()); }
  }
  if (/^export\s+default\b/m.test(s)) out.push('default');
  return [...new Set(out)].filter((n) => !/^(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD|dynamic|runtime|revalidate|maxDuration|metadata|generateMetadata|fetchCache|preferredRegion|dynamicParams)$/.test(n) || !isNextEntry(f));
}
const importedBy = (map, f, name) => {
  const m = map.get(f);
  if (!m) return [];
  return [...(m.get(name) || []), ...(m.get('*') || [])];
};

const report = { unusedExports: [], testOnlyExports: [], unimportedFiles: [], unrenderedComponents: [], uncalledHooks: [], deadRoutes: [], missingRoutes: [], unreadConfigKeys: [], editorOnlyConfigKeys: [], exportKeywordOnly: [], inertButtons: [] };

for (const f of scoped) {
  if (isNextEntry(f)) continue;
  const names = exportsOf(f);
  const anyImport = prodImports.get(f);
  if (!anyImport && !names.length === false) {
    // a file with exports nothing imports at all
  }
  const usedAny = !!anyImport;
  if (!usedAny && !/\.(test|spec)\./.test(f)) {
    report.unimportedFiles.push({ file: f, testImported: !!testImports.get(f), exports: names });
  }
  for (const n of names) {
    const prod = importedBy(prodImports, f, n).filter((i) => i.from !== f);
    if (prod.length) continue;
    const t = importedBy(testImports, f, n);
    // a name used only inside its own file is "export not needed", still listed (tests-only when a test imports it)
    const row = { file: f, name: n, internalUses: countInternal(f, n) };
    if (row.internalUses) report.exportKeywordOnly.push({ ...row, testImported: t.length > 0 });
    else (t.length ? report.testOnlyExports : report.unusedExports).push(row);
  }
}
function countInternal(f, name) {
  if (name === 'default') return null;
  const re = new RegExp(`(?<![\\w$.])${name.replace(/\$/g, '\\$')}(?![\\w$])`, 'g');
  return Math.max(0, (text.get(f).match(re) || []).length - 1);
}

// components / hooks: imported by a prod file but never rendered / called
for (const f of scoped) {
  if (!/\.(jsx|tsx)$/.test(f) && !/\.[jt]sx?$/.test(f)) continue;
  for (const n of exportsOf(f)) {
    const importers = importedBy(prodImports, f, n).filter((i) => i.from !== f);
    if (!importers.length) continue;
    if (importers.some((i) => i.alias === '' )) continue; // dynamic/require: assume used
    const isComp = /^[A-Z]/.test(n) && /\.(jsx|tsx)$/.test(f);
    const isHook = /^use[A-Z]/.test(n);
    if (!isComp && !isHook) continue;
    const used = importers.some((i) => {
      const s = text.get(i.from);
      const a = (i.alias || n).replace(/\$/g, '\\$');
      if (isComp) return new RegExp(`<${a}[\\s/>.]`).test(s) || new RegExp(`(?:component|render|as|Component|element)\\s*[:=]\\s*\\{?${a}\\b`).test(s) || new RegExp(`(?:createElement|lazy|memo|forwardRef)\\(\\s*${a}\\b`).test(s) || new RegExp(`[:,(\\[]\\s*${a}\\s*[,)\\]}]`).test(s.replace(new RegExp(`import[^;]*\\b${a}\\b[^;]*;`, 'g'), ''));
      return new RegExp(`(?<![\\w$.])${a}\\s*\\(`).test(s.replace(new RegExp(`import[^;]*\\b${a}\\b[^;]*;`, 'g'), ''));
    });
    if (!used) (isComp ? report.unrenderedComponents : report.uncalledHooks).push({ file: f, name: n, importedBy: [...new Set(importers.map((i) => i.from))] });
  }
}

// ---------------------------------------------------------------- API routes
const routeFiles = walk('app/api').filter((f) => /\/route\.[jt]s$/.test(f));
const routes = routeFiles.map((f) => {
  const url = '/' + f.replace(/^app\//, '').replace(/\/route\.[jt]s$/, '');
  const methods = [...text.get(f).matchAll(/export\s+(?:async\s+function|const)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g)].map((m) => m[1]);
  const re = new RegExp('^' + url.split('/').map((seg) => (/^\[.+\]$/.test(seg) ? '[^/]+' : seg.replace(/[.*+?^${}()|\\]/g, '\\$&'))).join('/') + '$');
  return { file: f, url, methods, re };
});

/** Callers: [{ url, method, file, via }]  url normalised with ${..} -> 'X' */
const callers = [];
const norm = (u) => u.replace(/\$\{[^}]*\}/g, 'X').replace(/[?#].*$/, '').replace(/\/+$/, '') || '/';
for (const f of nonTest) {
  const raw = text.get(f);
  const isApiClient = f === 'src/lib/landingPages/api.js';
  // 1. literals containing /api/...
  for (const m of raw.matchAll(/(?:[`'"]|\$\{[^}]*\})(\/api\/[^`'"\s]*)[`'"]/g)) {
    const u = norm(m[1]);
    const around = raw.slice(Math.max(0, m.index - 200), m.index + 400);
    const meth = around.match(/method:\s*['"](GET|POST|PUT|PATCH|DELETE)['"]/);
    callers.push({ url: u, method: meth ? meth[1] : null, file: f, via: null });
  }
  if (isApiClient) {
    const BASE = '/api/landing-pages';
    const chunks = raw.split(/^(?=export\s)/m);
    for (const c of chunks) {
      const nm = c.match(/^export\s+(?:async\s+)?(?:function\s+|const\s+)([A-Za-z_$][\w$]*)/);
      if (!nm) continue;
      const via = nm[1];
      for (const m of c.matchAll(/call\(\s*([`'"])([^`'"]*)\1\s*(?:,\s*\{([^}]*)\})?/g)) {
        const meth = (m[3] || '').match(/method:\s*['"](\w+)['"]/);
        callers.push({ url: norm(BASE + m[2]), method: meth ? meth[1] : 'GET', file: f, via });
      }
      for (const m of c.matchAll(/\$\{BASE\}([^`'"]*)[`'"]/g)) {
        const meth = c.match(/method:\s*['"](\w+)['"]/) || c.match(/\.open\(\s*['"](\w+)['"]/);   // fetch options, or XMLHttpRequest.open('POST', ...)
        callers.push({ url: norm(BASE + m[1]), method: meth ? meth[1] : (/sendBeacon/.test(c) ? 'POST' : 'GET'), file: f, via });
      }
      for (const m of c.matchAll(/\bsync\(\s*['"](\w+)['"]/g)) callers.push({ url: BASE + '/sync', method: m[1], file: f, via });
    }
  }
}
const apiFnImported = (via) => !via || importedBy(prodImports, 'src/lib/landingPages/api.js', via).some((i) => i.from !== 'src/lib/landingPages/api.js');
for (const r of routes.filter((x) => x.url.startsWith('/api/landing-pages'))) {
  for (const meth of r.methods) {
    const hits = callers.filter((c) => r.re.test(c.url) && (!c.method || c.method === meth));
    const live = hits.filter((c) => apiFnImported(c.via));
    if (!live.length) report.deadRoutes.push({ route: r.url, method: meth, file: r.file, callers: hits.map((h) => `${h.file}${h.via ? `#${h.via}` : ''}`) });
  }
}
for (const c of callers) {
  if (!scoped.includes(c.file) && !/^(src|app|lib|components)\//.test(c.file)) continue;
  if (!routes.some((r) => r.re.test(c.url)) && /^\/api\/landing-pages/.test(c.url)) report.missingRoutes.push({ url: c.url, file: c.file, via: c.via });
}
// any /api URL in scope files that matches no route at all (other studios' routes included)
for (const c of callers.filter((x) => scoped.includes(x.file) && !/^\/api\/landing-pages/.test(x.url))) {
  if (!routes.some((r) => r.re.test(c.url))) report.missingRoutes.push({ url: c.url, file: c.file, via: c.via });
}

// ---------------------------------------------------------------- config keys
async function configKeys() {
  const keys = new Set();
  try {
    const tpl = await import(pathToFileURL(path.join(ROOT, 'src/lib/landingPages/templates.js')).href);
    const ex = await import(pathToFileURL(path.join(ROOT, 'src/lib/landingPages/enhance/configExtras.js')).href);
    Object.keys(tpl.sanitizeConfig({})).forEach((k) => keys.add(k));
    Object.keys(ex.sanitizeExtras({})).forEach((k) => keys.add(k));
    // keys that only appear when set
    ['businessProfile', 'profileRevision'].forEach((k) => keys.add(k));
  } catch (e) {
    // fall back to parsing the return object literal
    const s = text.get('src/lib/landingPages/enhance/configExtras.js');
    for (const m of s.matchAll(/^\s{4}([a-zA-Z]+):\s/gm)) keys.add(m[1]);
    console.error('config keys: import failed, parsed text instead:', e.message);
  }
  return [...keys];
}
const SANITIZER_FILES = new Set(['src/lib/landingPages/templates.js', 'src/lib/landingPages/enhance/configExtras.js']);
const publicSide = (f) => f.startsWith('app/p/') || f.startsWith('src/lib/landingPages/puck/') || /^src\/lib\/landingPages\/(tracker|heat|api|ids|siteIcons|server\/(publicAccess|pages|contactVariant|interactions|attribution|publishGate|slugs))\./.test(f) || f.startsWith('app/api/landing-pages/');
const editorSide = (f) => f.startsWith('src/apps/video-pages/') || /^src\/lib\/landingPages\/enhance\//.test(f);
for (const key of await configKeys()) {
  const reRead = new RegExp(`(?:\\.|\\?\\.|\\[\\s*['"])${key}\\b|\\b${key}\\s*[:,}=]|\\{[^}]*\\b${key}\\b[^}]*\\}\\s*=|['"]${key}['"]`);
  const readers = { public: [], editor: [] };
  for (const f of scoped) {
    if (SANITIZER_FILES.has(f)) continue;
    const s = text.get(f);
    // a reader must touch it through a config-ish value
    const hit = new RegExp(`(?:config|cfg|c|page\\.config|draft|extras|base|current|next|merged)\\??\\.${key}\\b|\\b(?:const|let)\\s*\\{[^}]*\\b${key}\\b[^}]*\\}\\s*=|['"]${key}['"]`).test(s);
    if (!hit) continue;
    if (publicSide(f)) readers.public.push(f);
    else if (editorSide(f)) readers.editor.push(f);
  }
  if (!readers.public.length && !readers.editor.length) report.unreadConfigKeys.push({ key, publicReaders: readers.public, editorReaders: readers.editor });
  else if (!readers.public.length) report.editorOnlyConfigKeys.push({ key, publicReaders: readers.public, editorReaders: readers.editor });
}

// ---------------------------------------------------------------- inert buttons
function tagEnd(s, i) {
  let depth = 0; let q = null;
  for (let j = i; j < s.length; j++) {
    const ch = s[j];
    if (q) { if (ch === q && s[j - 1] !== '\\') q = null; continue; }
    if (ch === '"' || ch === "'" || ch === '`') { q = ch; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
    else if (ch === '>' && depth === 0 && s[j - 1] !== '=') return j;
  }
  return -1;
}
for (const f of scoped.filter((x) => /\.(jsx|tsx)$/.test(x))) {
  const s = text.get(f);
  for (const m of s.matchAll(/<(button|Button|IconButton|ToolbarButton)\b|role=["']button["']/g)) {
    const end = tagEnd(s, m.index + 1);
    if (end < 0) continue;
    const tag = s.slice(m.index, end + 1);
    const emptyHandler = /onClick=\{\s*(?:\(\s*\)\s*=>\s*(?:\{\s*\}|undefined|null)|undefined|null|noop)\s*\}/.test(tag) || /href=["']#["']/.test(tag);
    if (!emptyHandler && /\bonClick\b|\bonPointerDown\b|\bonMouseDown\b|\bonKeyDown\b|\bonChange\b|\{\s*\.\.\./.test(tag)) continue;
    if (!emptyHandler && /type=(?:"submit"|'submit'|\{)/.test(tag)) continue;
    if (!emptyHandler && /\bhref=|\basChild\b|\bas=/.test(tag)) continue;
    // a submit button inside a <form onSubmit> has no type attribute: treat an enclosing form as a handler
    const before = s.slice(0, m.index);
    const lastForm = before.lastIndexOf('<form');
    if (lastForm >= 0 && before.lastIndexOf('</form>') < lastForm && !/type=["']button["']/.test(tag)) continue;
    const line = s.slice(0, m.index).split('\n').length;
    report.inertButtons.push({ file: f, line, tag: tag.replace(/\s+/g, ' ').slice(0, 140) });
  }
}

// ---------------------------------------------------------------- output
const dedupe = (a, k) => [...new Map(a.map((x) => [k(x), x])).values()];
report.missingRoutes = dedupe(report.missingRoutes, (x) => `${x.url}|${x.file}`);
if (process.argv.includes('--json')) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const sec = (title, rows, fmt) => { console.log(`\n## ${title} (${rows.length})`); rows.forEach((r) => console.log('  ' + fmt(r))); };
  console.log(`Scope: ${SCOPE.join(', ')} (${scoped.length} non-test files). Static, regex based: every line needs triage.`);
  sec('unused exports (no importer anywhere, not used inside the file either)', report.unusedExports, (r) => `${r.file} :: ${r.name}`);
  sec('exports only tests import (not used inside the file)', report.testOnlyExports, (r) => `${r.file} :: ${r.name}`);
  sec('exports nobody imports but the file uses itself (export keyword only; low value)', report.exportKeywordOnly, (r) => `${r.file} :: ${r.name} (${r.internalUses}x inside${r.testImported ? ', tests import it' : ''})`);
  sec('files nothing imports', report.unimportedFiles, (r) => `${r.file}${r.testImported ? ' (tests import it)' : ''}`);
  sec('components imported but never rendered', report.unrenderedComponents, (r) => `${r.file} :: ${r.name} <- ${r.importedBy.join(', ')}`);
  sec('hooks imported but never called', report.uncalledHooks, (r) => `${r.file} :: ${r.name} <- ${r.importedBy.join(', ')}`);
  sec('API route methods with no live caller', report.deadRoutes, (r) => `${r.method} ${r.route} (${r.file})${r.callers.length ? ` callers only in uncalled fns: ${r.callers.join(', ')}` : ''}`);
  sec('/api URLs that match no route', report.missingRoutes, (r) => `${r.url} in ${r.file}${r.via ? `#${r.via}` : ''}`);
  sec('config keys the sanitizers keep that NOTHING reads (public page, puck renderer or editor)', report.unreadConfigKeys, (r) => r.key);
  sec('config keys read by the editor only (info: private by design or editor-side state)', report.editorOnlyConfigKeys, (r) => `${r.key}: ${r.editorReaders.join(', ')}`);
  sec('buttons with no handler', report.inertButtons, (r) => `${r.file}:${r.line} ${r.tag}`);
}
