// Accessibility sweep of PUBLISHED Video Pages: every design in src/lib/landingPages/puck/designs.js is seeded as a published page,
// opened at /p/<id> at 1280 and 390 wide, and axe-core (devDependency, injected unmodified) runs with the WCAG 2.0 A + AA rule tags.
// No rule is disabled and no selector is excluded. Third-party iframes (e.g. a YouTube/Vimeo embed) are never entered: axe is injected
// into the top frame only, so their content is out of scope; the iframe element itself (title etc.) is still checked.
// RESUME=1 skips design/width pairs already in the results file.
//   LABEL=before|after BASE=http://localhost:3501 FAKE=http://127.0.0.1:54601 E2E_OUT=<dir> node scripts/e2e-video-pages/a11y-sweep.cjs
// Needs the dev server + fake Supabase (see run.sh; the fake takes FAKE_PORT). Writes <E2E_OUT>/results-a11y.json (keeps the other label).
// ONLY=a,b limits designs; WIDTHS=1280,390.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3501'; const FAKE = process.env.FAKE || 'http://127.0.0.1:54601';
const LABEL = process.env.LABEL || 'after'; const WIDTHS = (process.env.WIDTHS || '1280,390').split(',').map(Number);
const OUT = process.env.E2E_OUT || path.resolve(__dirname, '../../docs/video-pages/browser-results'); fs.mkdirSync(OUT, { recursive: true });
const withTimeout = (pr, ms, what) => Promise.race([pr, new Promise((_, rej) => setTimeout(() => rej(new Error(what + ' timed out')), ms))]);
const TAGS = ['wcag2a', 'wcag2aa'];
(async () => {
  const { PUCK_TEMPLATES } = await import(path.resolve(__dirname, '../../src/lib/landingPages/puck/designs.js'));
  const { defaultConfig } = await import(path.resolve(__dirname, '../../src/lib/landingPages/templates.js'));
  const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
  const designs = PUCK_TEMPLATES.map((t) => t.id).filter((id) => !only || only.includes(id));
  const idOf = (tpl) => ('A11y' + tpl.replace(/[^a-z0-9]/gi, '')).slice(0, 28);
  const now = new Date().toISOString(); const pages = {};
  for (const tpl of designs) pages[idOf(tpl)] = { id: idOf(tpl), clerk_user_id: 'user_x', title: `Demo ${tpl}`, video_url: 'https://cdn.test/clip.webm', poster_url: null, duration: 4, source: {}, config: defaultConfig(tpl, { title: 'Demo' }), published: true, view_count: 0, created_at: now, updated_at: now };
  const sres = await fetch(FAKE + '/__seed', { method: 'POST', body: JSON.stringify({ pages }) }); if (!sres.ok) throw new Error('seed failed');
  const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'); const axeVersion = require('axe-core/package.json').version;
  const b = await chromium.launch({ args: ['--no-proxy-server'] });
  const resumeFile = path.join(OUT, 'results-a11y.json');
  const resumeFrom = process.env.RESUME && fs.existsSync(resumeFile) ? (JSON.parse(fs.readFileSync(resumeFile, 'utf8'))[LABEL] || {}) : {};
  const report = {}; const detail = {}; const failed = [];
  for (const W of WIDTHS) {
    const ctx = await b.newContext({ viewport: { width: W, height: 900 } });
    await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
    await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid/, (r) => r.abort());
    await ctx.route('https://cdn.test/**', (r) => r.abort());
    let p = await ctx.newPage();
    for (const tpl of designs) {
      const id = idOf(tpl); let res;
      if (process.env.RESUME && (resumeFrom[tpl] || {})[W]) continue;
      for (let attempt = 0; attempt < 2 && !res; attempt++) try {
        res = await withTimeout((async () => {
        await p.goto(`${BASE}/p/${id}`, { waitUntil: 'domcontentloaded', timeout: 150000 }); await p.waitForTimeout(2500);
        await p.evaluate(axeSrc + '\n;undefined');
        return p.evaluate(async (tags) => {
          const r = await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] });
          return r.violations.map((v) => ({ rule: v.id, impact: v.impact, nodes: v.nodes.length, samples: v.nodes.slice(0, 3).map((n) => ({ target: n.target.join(' '), html: n.html.slice(0, 160), why: (n.any.concat(n.all, n.none)[0] || {}).message })) }));
        }, TAGS); })(), 180000, 'page scan');
      } catch (e) { console.log(`  retry ${tpl}@${W}: ${String(e).slice(0, 100)}`); await p.close().catch(() => {}); p = await ctx.newPage(); await new Promise((r) => setTimeout(r, 4000)); }
      if (!res) { failed.push(`${tpl}@${W}`); console.log(`${tpl} @${W}: NOT SCANNED (page did not load)`); continue; }
      (report[tpl] ||= {})[W] = { violations: res.length, nodes: res.reduce((a, v) => a + v.nodes, 0), rules: Object.fromEntries(res.map((v) => [v.rule, v.nodes])) };
      (detail[tpl] ||= {})[W] = res;
      console.log(`${tpl} @${W}: ${res.length} rules, ${report[tpl][W].nodes} nodes  ${res.map((v) => v.rule + 'x' + v.nodes).join(' ')}`);
    }
    await ctx.close();
  }
  await b.close();
  const file = path.join(OUT, 'results-a11y.json');
  const prev = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  prev.tool = `axe-core ${axeVersion}`; prev.tags = TAGS; prev.widths = WIDTHS; prev.note = 'Published /p/<id> pages, one per design. No rule disabled, no selector excluded. Third-party iframes are not entered (axe runs in the top frame only).';
  // merge per design/width so a run can be split with ONLY=/WIDTHS= (a shared box can recycle the dev server mid-run)
  for (const [k, o] of [[LABEL, report], [LABEL + 'Detail', detail]]) { prev[k] ||= {}; for (const t in o) prev[k][t] = { ...(prev[k][t] || {}), ...o[t] }; }
  const merged = prev[LABEL];
  const total = (r) => Object.values(r).reduce((a, w) => a + Object.values(w).reduce((x, y) => x + y.nodes, 0), 0);
  prev.totals = { ...(prev.totals || {}), [LABEL]: { nodes: total(merged), designsWithViolations: Object.values(merged).filter((w) => Object.values(w).some((x) => x.violations)).length, designs: Object.keys(merged).length } };
  fs.writeFileSync(file, JSON.stringify(prev, null, 1)); console.log('totals', JSON.stringify(prev.totals[LABEL])); if (failed.length) { console.log('NOT SCANNED:', failed.join(' ')); process.exitCode = 2; }
})().catch((e) => { console.error('FAILED', e.message.slice(0, 400)); process.exit(1); });
