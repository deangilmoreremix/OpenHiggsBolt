// Renders EVERY Video Pages design as a published page (1280 and 390 wide, with and without a personal link) and records
// console errors, failed requests, broken images, sideways scroll, empty sections and unresolved {{tokens}}.
//   BASE=http://localhost:3504 DB=http://127.0.0.1:54604 OUT=docs/video-pages/design-audit node scripts/e2e-video-pages/design-audit.cjs
// Needs a Next dev server and a fake-supabase.cjs on the ports above (fake-supabase.cjs listens on 54399 as shipped; a copy with
// the port replaced is fine). Product code is not touched. ONLY=puck-neon,puck-poster limits the run.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const BASE = process.env.BASE || 'http://localhost:3111'; const DB = process.env.DB || 'http://127.0.0.1:54399';
const OUT = process.env.OUT || path.join(__dirname, '../../docs/video-pages/design-audit'); fs.mkdirSync(OUT, { recursive: true });
const SHOTS = process.env.SHOTS || require('node:os').tmpdir() + '/design-audit-shots'; fs.mkdirSync(SHOTS, { recursive: true });
const PNG1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const CLIPF = path.join(SHOTS, 'clip.webm'); let CLIP = '';
try { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=duration=4:size=320x180:rate=15', '-c:v', 'libvpx', '-b:v', '150k', CLIPF]); CLIP = CLIPF; } catch { /* no ffmpeg: video request is aborted */ }
const TOKEN = /\{\{[^}]*\}\}|\[\[|\]\]/;
const CONTACT = { firstname: 'Maya', lastname: 'Lopez', company: 'Brightline', role: 'Owner', city: 'Denver', custom1: 'One', custom2: 'Two', custom3: 'Three' };

(async () => {
  const { PUCK_TEMPLATES } = await import(path.resolve(__dirname, '../../src/lib/landingPages/puck/designs.js'));
  const { defaultConfig } = await import(path.resolve(__dirname, '../../src/lib/landingPages/templates.js'));
  const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
  const [shard, shards] = (process.env.SHARD || '0/1').split('/').map(Number); const PARTS = path.join(OUT, 'parts'); fs.mkdirSync(PARTS, { recursive: true });
  const designs = PUCK_TEMPLATES.filter((t, i) => (!only || only.includes(t.id)) && i % shards === shard);
  const pages = {}; const contacts = {}; const pid = {};
  designs.forEach((t, i) => {
    const n = String(PUCK_TEMPLATES.findIndex((x) => x.id === t.id)).padStart(2, '0'); const id = `AuditDsn${n}`; pid[t.id] = id;
    pages[id] = { id, clerk_user_id: 'user_x', title: `Audit ${t.id}`, video_url: 'https://cdn.test/clip.webm', poster_url: null, duration: 4, source: {}, config: defaultConfig(t.id, { title: 'Audit' }), published: true, view_count: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    contacts[`audCt${n}xxxx`] = { id: `audCt${n}xxxx`, page_id: id, fields: { ...CONTACT, email: 'maya@x.io' } };
  });
  const sres = await fetch(DB + '/__seed', { method: 'POST', body: JSON.stringify({ pages, contacts }) }); if (!sres.ok) throw new Error('seed failed ' + sres.status);
  if (process.env.MERGE) { await finish(); return; }
  const b = await chromium.launch({ args: ['--no-proxy-server', '--autoplay-policy=no-user-gesture-required'] });
  const results = [];
  for (const t of designs) {
    const id = pid[t.id]; const n = id.slice(-2); const r = { id: t.id, name: t.name, pageId: id, runs: {} };
    for (const W of [1280, 390]) for (const mode of ['generic', 'personal']) {
      const ctx = await b.newContext({ viewport: { width: W, height: W === 1280 ? 900 : 844 }, deviceScaleFactor: 1 });
      await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
      await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid/, (rt) => rt.abort());
      await ctx.route('https://cdn.test/**', (rt) => (/\.(webm|mp4)$/.test(rt.request().url()) ? (CLIP ? rt.fulfill({ status: 200, contentType: 'video/webm', body: fs.readFileSync(CLIP) }) : rt.abort()) : rt.fulfill({ status: 200, contentType: 'image/png', body: PNG1 })));
      const p = await ctx.newPage(); const consoleErrors = []; const failed = []; const bad = [];
      p.on('console', (m) => { if (m.type() === 'error' && !/clerk|Failed to load resource: net::ERR_FAILED|Failed to load resource.*(401|403)/i.test(m.text())) consoleErrors.push(m.text().slice(0, 200)); });
      p.on('pageerror', (e) => { if (!/clerk/i.test(String(e))) consoleErrors.push('pageerror: ' + String(e).slice(0, 200)); });
      p.on('requestfailed', (q) => { const u = q.url(); if (!/clerk/i.test(u) && !/_next\/static.*hot-update|\/_next\/webpack-hmr/.test(u)) failed.push(`${q.failure()?.errorText || 'failed'} ${u.slice(0, 160)}`); });
      p.on('response', (rs) => { if (rs.status() >= 400 && !/clerk/i.test(rs.url())) bad.push(`${rs.status()} ${rs.url().slice(0, 160)}`); });
      let status = 0;
      try {
        const resp = await p.goto(`${BASE}/p/${id}${mode === 'personal' ? `?c=audCt${n}xxxx` : ''}`, { waitUntil: 'domcontentloaded', timeout: 150000 }); status = resp.status();
        await p.waitForLoadState('load', { timeout: 60000 }).catch(() => {});
        await p.waitForTimeout(1200);
        // scroll through so lazy images load
        await p.evaluate(async () => { const h = document.documentElement.scrollHeight; for (let y = 0; y < h; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } window.scrollTo(0, 0); });
        await p.waitForTimeout(300);
      } catch (e) { consoleErrors.push('navigation: ' + String(e).slice(0, 160)); }
      const dom = await p.evaluate(() => {
        const out = { overflow: document.documentElement.scrollWidth - window.innerWidth, bodyText: document.body.innerText || '', brokenImages: [], zeroImages: [], emptySections: [], tokenAttrs: [], h1: document.querySelectorAll('h1').length, sections: 0, height: document.documentElement.scrollHeight };
        const imgs = [...document.querySelectorAll('img')];
        for (const im of imgs) { const rc = im.getBoundingClientRect(); const lab = (im.currentSrc || im.src || '').slice(0, 120); if (im.offsetParent === null && getComputedStyle(im).position !== 'fixed') continue; if (!im.complete || im.naturalWidth === 0) out.brokenImages.push(lab); else if (rc.width < 2 || rc.height < 2) out.zeroImages.push(lab); }
        for (const v of document.querySelectorAll('video')) { if (v.offsetParent === null) continue; const rc = v.getBoundingClientRect(); if (rc.width < 2 || rc.height < 2) out.zeroImages.push('video'); }
        const root = document.querySelector('main') || document.body;
        // empty sections: a rendered block with no text, media, svg, input or background image
        const cands = [...document.querySelectorAll('section, header, footer, nav, [class*="pk-"]')].filter((e) => e instanceof HTMLElement && !/^(IMG|VIDEO|INPUT|BUTTON|A)$/.test(e.tagName) && !e.parentElement.closest('section, header, footer, nav'));
        out.sections = cands.length;
        for (const e of cands) { const rc = e.getBoundingClientRect(); const has = (e.innerText || e.textContent || '').trim() || e.querySelector('img, video, svg, canvas, iframe, input, button, a'); const bg = getComputedStyle(e).backgroundImage !== 'none'; if (!has && !bg && rc.height > 0) out.emptySections.push(`${e.tagName.toLowerCase()}.${String(e.className).slice(0, 40)} h=${Math.round(rc.height)}`); }
        for (const e of document.querySelectorAll('[alt],[title],[aria-label],[placeholder],[href],[src]')) for (const a of ['alt', 'title', 'aria-label', 'placeholder', 'href', 'src']) { const v = e.getAttribute(a); if (v && /\{\{|%7B%7B/i.test(v)) out.tokenAttrs.push(`${a}=${v.slice(0, 80)}`); }
        return out;
      });
      const tokenText = (dom.bodyText.match(/\{\{[^}]*\}\}|\[\[|\]\]/g) || []).slice(0, 6);
      const run = { status, overflow: dom.overflow, consoleErrors: [...new Set(consoleErrors)].slice(0, 6), failedRequests: [...new Set(failed)].slice(0, 6), badResponses: [...new Set(bad)].slice(0, 6), brokenImages: [...new Set(dom.brokenImages)].slice(0, 6), zeroSizeMedia: [...new Set(dom.zeroImages)].slice(0, 6), emptySections: dom.emptySections.slice(0, 6), unresolvedTokens: tokenText, tokenAttrs: dom.tokenAttrs.slice(0, 4), h1: dom.h1, height: dom.height };
      r.runs[`${W}-${mode}`] = run;
      if (mode === 'personal') { const f = path.join(SHOTS, `${id}-${W}.jpg`); await p.screenshot({ path: f, type: 'jpeg', quality: 60, clip: { x: 0, y: 0, width: W, height: W === 1280 ? 900 : 844 } }); }
      await ctx.close();
    }
    const bad = Object.entries(r.runs).filter(([, v]) => v.status !== 200 || v.overflow > 1 || v.consoleErrors.length || v.failedRequests.length || v.badResponses.length || v.brokenImages.length || v.zeroSizeMedia.length || v.emptySections.length || v.unresolvedTokens.length || v.tokenAttrs.length).map(([k]) => k);
    r.ok = bad.length === 0; r.flagged = bad; results.push(r); fs.writeFileSync(path.join(PARTS, `${t.id}.json`), JSON.stringify(r)); console.log(r.ok ? 'OK  ' : 'FLAG', t.id, bad.join(','));
  }
  await b.close();
  if (shards > 1) { console.log('shard done; run MERGE=1 to build results.json and the contact sheet'); return; }
  await finish();
  // contact sheet
  async function finish() {
  const results = PUCK_TEMPLATES.map((t) => { const f = path.join(PARTS, `${t.id}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; }).filter(Boolean);
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ generated: new Date().toISOString(), designs: results.length, flagged: results.filter((r) => !r.ok).length, results }, null, 1));
  const ctx2 = await (await chromium.launch()).newContext({ viewport: { width: 1760, height: 900 } }); const pg = await ctx2.newPage();
  const cell = (r, W) => { const f = path.join(SHOTS, `${r.pageId}-${W}.jpg`); return fs.existsSync(f) ? `<img src="data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}">` : ''; };
  const html = `<body style="margin:0;background:#111;color:#ddd;font:9px sans-serif"><div style="display:grid;grid-template-columns:repeat(11,155px);gap:4px;padding:4px">${results.map((r) => `<div style="${r.ok ? '' : 'outline:2px solid #f43'}"><div style="display:flex;gap:2px"><div style="width:115px;height:81px;overflow:hidden">${cell(r, 1280).replace('<img', '<img style="width:115px"')}</div><div style="width:36px;height:81px;overflow:hidden">${cell(r, 390).replace('<img', '<img style="width:36px"')}</div></div>${r.id.replace('puck-', '')}</div>`).join('')}</div></body>`;
  await pg.setContent(html); await pg.waitForTimeout(500);
  await pg.screenshot({ path: path.join(OUT, 'contact-sheet.jpg'), type: 'jpeg', quality: 55, fullPage: true });
  await ctx2.browser().close();
  console.log(`done: ${results.length} designs, ${results.filter((r) => !r.ok).length} flagged`);
  }
  if (process.env.MERGE) await finish();
})().catch((e) => { console.error('FAILED', e.stack || e); process.exit(1); });
