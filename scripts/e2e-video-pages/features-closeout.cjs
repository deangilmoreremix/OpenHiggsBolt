// Close-out checks for rows that were "partial" because nothing had been shown in a browser (VP-071, VP-081..083, VP-090, VP-114, VP-133).
//   SPECS=closeout bash scripts/e2e-video-pages/run.sh      (or: BASE=... FAKE=... node scripts/e2e-video-pages/features-closeout.cjs)
// STAND-INS: Supabase REST (in memory), Clerk signed out (dummy keys), the studio picker and PublishPanel mounted by dev-only harness pages
// (harness-page.tsx, harness-publish.tsx), https origin faked for the PublishPanel. NOT production verification.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111'; const SB = process.env.FAKE || 'http://127.0.0.1:54399';
const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); fs.mkdirSync(OUT, { recursive: true });
const seed = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed.json'), 'utf8'));
const clone = (v) => JSON.parse(JSON.stringify(v)); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = { generatedAt: new Date().toISOString(), standIn: ['Supabase REST (stand-in, in memory)', 'Clerk signed out', 'studio picker and PublishPanel mounted by dev-only harness pages', 'https origin faked for the PublishPanel'], checks: [], notTestable: [] };
const assert = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
async function check(vp, name, fn) {
  const ids = [].concat(vp);
  try { await fn(); results.checks.push({ vp: ids, name, ok: true, detail: '' }); console.log(`PASS  [${ids.join(',')}] ${name}`); }
  catch (e) { const detail = String((e && e.message) || e).slice(0, 700); results.checks.push({ vp: ids, name, ok: false, detail }); console.log(`FAIL  [${ids.join(',')}] ${name}\n      ${detail}`); }
}
const json = (route, obj, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) });
const state = async () => (await fetch(SB + '/__state')).json();
const seedPage = (page) => fetch(SB + '/__seed', { method: 'POST', body: JSON.stringify({ pages: { [page.id]: page } }) });
const stamp = new Date().toISOString();
const ruleRow = (id, formOptions) => {
  const r = clone(seed.pages.StartPage01); r.id = id; r.title = `Closeout ${id}`; r.published = true; r.created_at = stamp; r.updated_at = stamp;
  const hero = r.config.puck.content.find((c) => c.type === 'Hero'); hero.props.formOptions = formOptions; return r;
};
const RULES = { afterRules: [
  { key: 'company', op: 'contains', value: 'dental', action: 'button', url: 'https://example.org/dentists', buttonText: 'Dentist booking' },
  { key: 'company', op: 'is', value: 'VIP Co', action: 'redirect', url: 'https://example.org/vip', buttonText: 'x' },
  { key: 'company', op: 'contains', value: 'evil', action: 'redirect', url: 'http://insecure.example.org/steal', buttonText: 'x' },
] };

async function publicCtx(b, { w = 1280, h = 900, reducedMotion = 'no-preference' } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, reducedMotion });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test/, (r) => r.abort());
  return ctx;
}
async function openPublic(ctx, qs) {
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', (e) => { if (!/Clerk|failed_to_load_clerk/.test(String(e))) p.errors.push(String(e).slice(0, 200)); });
  await p.goto(`${BASE}${qs}`, { waitUntil: 'domcontentloaded', timeout: 150000 }); await p.waitForSelector('.pk-page', { timeout: 90000 });
  await p.waitForFunction(() => [...document.querySelectorAll('.pk-page *')].slice(0, 400).some((el) => Object.keys(el).some((k) => k.startsWith('__reactProps'))), null, { timeout: 90000 });
  return p;
}
const waitLead = async (match, ms = 40000) => { const end = Date.now() + ms; while (Date.now() < end) { const l = (await state()).leads.find(match); if (l) return l; await sleep(500); } return null; };

async function main() {
  const b = await chromium.launch({ args: ['--no-proxy-server'] });
  try {
    await seedPage(ruleRow('closeRules01', RULES)); await seedPage(ruleRow('closeRules02', RULES)); await seedPage(ruleRow('closeRules03', RULES));
    await seedPage(ruleRow('closeRules04', RULES));

    // ================================================================ VP-071 progressive profiling
    await check(['VP-071'], 'an anonymous visitor is asked every box (name, e-mail, company)', async () => {
      const ctx = await publicCtx(b); const p = await openPublic(ctx, '/p/StartPage01');
      const labels = await p.locator('.pk-hero-form form input:visible').evaluateAll((els) => els.map((e) => e.name || e.type));
      assert(labels.includes('name') && labels.includes('email') && labels.includes('company'), 'boxes: ' + JSON.stringify(labels)); await ctx.close();
    });
    await check(['VP-071', 'VP-056'], 'a personal link hides the boxes it already answers (name, company), still asks for e-mail, and sends the known values with the lead', async () => {
      const ctx = await publicCtx(b); const p = await openPublic(ctx, '/p/StartPage01?c=contactMaya1');
      const names = await p.locator('.pk-hero-form form input:visible').evaluateAll((els) => els.map((e) => e.name || e.type));
      assert(names.includes('email') && !names.includes('name') && !names.includes('company'), 'boxes: ' + JSON.stringify(names));
      const mail = `maya.${Date.now()}@progressive.test`;
      await p.locator('.pk-hero-form form input[type=email]').fill(mail); await p.locator('.pk-hero-form form button[type=submit]').click();
      const lead = await waitLead((l) => l.page_id === 'StartPage01' && Object.values(l.data).includes(mail));
      assert(lead, 'lead not stored'); const vals = Object.values(lead.data);
      assert(vals.includes('Maya') && vals.includes('Brightline'), 'known values not sent: ' + JSON.stringify(lead.data));
      assert(!(await p.content()).includes('maya@x.io'), 'the contact e-mail is in the page');
      await ctx.close();
    });

    // ================================================================ VP-090 conversion action rules
    const submitAs = async (pageId, company, mailTag) => {
      const ctx = await publicCtx(b); const p = await openPublic(ctx, `/p/${pageId}`); const mail = `rule.${mailTag}.${Date.now()}@rules.test`; const asked = [];
      await ctx.route(/example\.org|insecure\.example\.org/, (r) => { asked.push(r.request().url()); return r.fulfill({ status: 200, contentType: 'text/html', body: '<h1>destination</h1>' }); });
      const f = p.locator('.pk-hero-form form'); await f.locator('input[name=name]').fill('Rule Tester'); await f.locator('input[type=email]').fill(mail); await f.locator('input[name=company]').fill(company);
      await f.locator('button[type=submit]').click(); await p.locator('.pk-hero-form .pk-form--done').waitFor({ timeout: 60000 });
      return { p, ctx, asked, mail };
    };
    await check(['VP-090'], 'a matching rule shows its own thank-you button (company contains "dental") with the rule\'s https link', async () => {
      const { p, ctx } = await submitAs('closeRules01', 'Harbor DENTAL Care', 'a');
      const a = p.locator('.pk-hero-form .pk-form--done a', { hasText: 'Dentist booking' }); assert(await a.count() === 1, 'rule button missing: ' + (await p.locator('.pk-hero-form .pk-form--done').innerText()));
      assert(await a.getAttribute('href') === 'https://example.org/dentists', 'href ' + await a.getAttribute('href')); await p.screenshot({ path: path.join(OUT, 'browser-verify-rules-button.jpg'), type: 'jpeg', quality: 55 }); await ctx.close();
    });
    await check(['VP-090'], 'no rule matches: the normal thank-you only, no button, no navigation', async () => {
      const { p, ctx, asked } = await submitAs('closeRules02', 'Summit Bikes', 'b'); await sleep(2500);
      assert(await p.locator('.pk-hero-form .pk-form--done a').count() === 0, 'a button appeared'); assert(asked.length === 0, 'navigated: ' + asked.join(',')); assert(new URL(p.url()).pathname === '/p/closeRules02', 'left the page: ' + p.url()); await ctx.close();
    });
    await check(['VP-090'], 'a redirect rule sends the visitor to its https page after the thank-you', async () => {
      const { p, ctx, asked } = await submitAs('closeRules03', 'VIP Co', 'c');
      const end = Date.now() + 15000; while (Date.now() < end && !asked.some((u) => u.startsWith('https://example.org/vip'))) await sleep(300);
      assert(asked.some((u) => u.startsWith('https://example.org/vip')), 'no navigation to the rule destination: ' + JSON.stringify(asked)); await ctx.close();
    });
    await check(['VP-090'], 'a rule with a non-https destination was dropped when read, so it never redirects', async () => {
      const { p, ctx, asked } = await submitAs('closeRules04', 'evil Corp', 'd'); await sleep(2500);
      assert(!asked.some((u) => /insecure/.test(u)), 'went to the insecure destination'); assert(await p.locator('.pk-hero-form .pk-form--done a').count() === 0, 'a button appeared'); await ctx.close();
    });

    // ================================================================ VP-133 reduced motion on the public page
    const motion = (p) => p.evaluate(() => {
      const out = { transitions: 0, longT: 0, longestT: 0, animations: 0, longA: 0, smooth: getComputedStyle(document.documentElement).scrollBehavior };
      const s = (v) => Math.max(0, ...String(v).split(',').map((x) => (x.includes('ms') ? parseFloat(x) / 1000 : parseFloat(x)) || 0));
      document.querySelectorAll('.pk-page, .pk-page *').forEach((el) => { const cs = getComputedStyle(el); const t = s(cs.transitionDuration); const a = cs.animationName !== 'none' ? s(cs.animationDuration) : 0;
        if (t > 0) out.transitions += 1; if (t > 0.001) out.longT += 1; out.longestT = Math.max(out.longestT, t); if (cs.animationName !== 'none') out.animations += 1; if (a > 0.001) out.longA += 1; });
      return out;
    });
    await check(['VP-133'], 'with motion allowed the page has real transitions (so the next check means something); with reduced motion on, none lasts more than a frame and smooth scrolling is off', async () => {
      const normal = await publicCtx(b); const pn = await openPublic(normal, '/p/StartPage01'); const mn = await motion(pn);
      assert(mn.longT > 0, 'the page has no transitions to reduce: ' + JSON.stringify(mn)); await normal.close();
      const reduced = await publicCtx(b, { reducedMotion: 'reduce' }); const pr = await openPublic(reduced, '/p/StartPage01'); const mr = await motion(pr);
      assert(mr.longT === 0 && mr.longA === 0, 'motion left: ' + JSON.stringify(mr)); assert(mr.smooth !== 'smooth', 'smooth scrolling left'); await reduced.close();
    });
    await check(['VP-133'], 'an element with its own long animation and transition (older design CSS) is stopped by the page-wide rule under reduced motion and runs normally otherwise', async () => {
      for (const [rm, expectLong] of [['no-preference', true], ['reduce', false]]) {
        const ctx = await publicCtx(b, { reducedMotion: rm }); const p = await openPublic(ctx, '/p/StartPage01');
        const r = await p.evaluate(() => { const st = document.createElement('style'); st.textContent = '@keyframes closeout-spin { from { opacity: 0 } to { opacity: 1 } } .closeout-probe { animation: closeout-spin 3s linear infinite; transition: opacity 2s; scroll-behavior: smooth; }'; document.head.appendChild(st);
          const el = document.createElement('div'); el.className = 'closeout-probe'; document.querySelector('.pk-page').appendChild(el); const cs = getComputedStyle(el); return { a: cs.animationDuration, i: cs.animationIterationCount, t: cs.transitionDuration, s: cs.scrollBehavior }; });
        if (expectLong) assert(r.a === '3s' && r.i === 'infinite' && r.t === '2s', 'normal: ' + JSON.stringify(r));
        else assert(parseFloat(r.a) <= 0.0001 && r.i === '1' && parseFloat(r.t) <= 0.0001 && r.s === 'auto', 'reduced: ' + JSON.stringify(r));
        await ctx.close();
      }
    });

    // ================================================================ VP-114 branded sharing assets (PublishPanel, https origin faked)
    {
      const ctx = await b.newContext({ viewport: { width: 1400, height: 1000 }, acceptDownloads: true }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => { if (!/Clerk|failed_to_load_clerk/.test(String(e))) errs.push(String(e).slice(0, 200)); });
      await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
      await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test/, (r) => r.abort());
      await p.goto(`${BASE}/harness-e2e-publish?mode=panel&accent=${encodeURIComponent('#b02a37')}`, { waitUntil: 'domcontentloaded', timeout: 150000 });
      await p.waitForSelector('[data-testid=share-card] svg', { timeout: 120000 }); await p.waitForTimeout(500);
      await check(['VP-114'], 'the panel shows a branded social card made from the page: its title, business name, link and accent colour', async () => {
        const svg = await p.locator('[data-testid=share-card]').innerHTML();
        for (const w of ['Pub QR page', 'Luna Trattoria', 'smartvid.app/p/pubQrPage01', '#b02a37', '#fff8f0']) assert(svg.includes(w), `card is missing ${w}`);
        const box = await p.locator('[data-testid=share-card] > svg').boundingBox(); assert(box && Math.abs(box.width / box.height - 1200 / 630) < 0.02, 'aspect ' + JSON.stringify(box));
        await p.locator('[data-testid=share-assets]').screenshot({ path: path.join(OUT, 'browser-verify-share-assets.jpg'), type: 'jpeg', quality: 60 });
      });
      await check(['VP-114', 'VP-132'], 'the sharing pictures fit tablet and phone widths: the 1200 px card scales down and nothing scrolls sideways (found by features-publish.cjs when the card was first added)', async () => {
        for (const [w, h] of [[768, 1024], [390, 844]]) {
          await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(300);
          const m = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - window.innerWidth, card: document.querySelector('[data-testid=share-card] > svg').getBoundingClientRect().width }));
          assert(m.over <= 0, `${w}px: scrolls sideways by ${m.over}`); assert(m.card > 150 && m.card <= w, `${w}px: card is ${m.card}px wide`);
        }
        await p.setViewportSize({ width: 1400, height: 1000 });
      });
      await check(['VP-114'], 'Social card (PNG) downloads a real 1200 x 630 PNG that is not blank', async () => {
        const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.getByRole('button', { name: 'Social card (PNG)' }).click()]);
        const file = path.join(OUT, 'closeout-card.png'); await dl.saveAs(file); const buf = fs.readFileSync(file);
        assert(buf.slice(1, 4).toString() === 'PNG', 'not a PNG'); assert(buf.readUInt32BE(16) === 1200 && buf.readUInt32BE(20) === 630, `size ${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)}`); assert(buf.length > 4000, 'PNG looks blank: ' + buf.length + ' bytes');
        assert(/social-card\.png$/.test(dl.suggestedFilename()), dl.suggestedFilename());
        const px = await p.evaluate(async (u) => { const im = new Image(); im.src = u; await im.decode(); const c = document.createElement('canvas'); c.width = 1200; c.height = 630; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = (px, py) => [...x.getImageData(px, py, 1, 1).data].slice(0, 3); return { bg: d(600, 20), bar: d(10, 300) }; }, `data:image/png;base64,${buf.toString('base64')}`);
        assert(px.bg.join() === '255,248,240', 'background pixel ' + px.bg); assert(px.bar.join() === '176,42,55', 'accent bar pixel ' + px.bar);
      });
      const matrix = (url) => { const QR = require('qrcode'); const q = QR.create(url, { errorCorrectionLevel: 'M' }); const n = q.modules.size; return { n, rows: Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => (q.modules.get(r, c) ? '1' : '0')).join('')) }; };
      await check(['VP-114', 'VP-109'], 'the branded QR downloads in the accent colour, and every module still matches the QR for the page link (it scans)', async () => {
        const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.getByRole('button', { name: 'Branded QR (SVG)' }).click()]);
        const file = path.join(OUT, 'closeout-qr.svg'); await dl.saveAs(file); const svg = fs.readFileSync(file, 'utf8'); assert(svg.includes('stroke="#b02a37"') && !svg.includes('#000000'), 'not recoloured');
        const exp = matrix('https://smartvid.app/p/pubQrPage01');
        const bad = await p.evaluate(async ({ svg, exp }) => {
          const im = new Image(); im.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })); await im.decode(); const S = 1024; const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, S, S); x.drawImage(im, 0, 0, S, S);
          const total = exp.n + 4; const step = S / total; let bad = 0; for (let r = 0; r < exp.n; r++) for (let col = 0; col < exp.n; col++) { const d = x.getImageData(Math.floor((col + 2.5) * step), Math.floor((r + 2.5) * step), 1, 1).data; const dark = (0.2126 * d[0] + 0.7152 * d[1] + 0.0722 * d[2]) < 128 ? '1' : '0'; if (dark !== exp.rows[r][col]) bad++; } return bad;
        }, { svg, exp });
        assert(bad === 0, `${bad} modules differ`);
      });
      await check(['VP-114'], 'a pale accent (#ffee00) would not scan, so the QR falls back to near-black while the card keeps the accent', async () => {
        await p.goto(`${BASE}/harness-e2e-publish?mode=panel&accent=${encodeURIComponent('#ffee00')}`, { waitUntil: 'domcontentloaded', timeout: 150000 }); await p.waitForSelector('[data-testid=share-card] svg', { timeout: 120000 });
        const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.getByRole('button', { name: 'Branded QR (SVG)' }).click()]);
        const file = path.join(OUT, 'closeout-qr-pale.svg'); await dl.saveAs(file); const svg = fs.readFileSync(file, 'utf8'); assert(svg.includes('stroke="#111827"') && !svg.includes('#ffee00'), 'pale ink kept');
        assert((await p.locator('[data-testid=share-card]').innerHTML()).includes('#ffee00'), 'card lost its accent');
      });
      await check(['VP-114'], 'no accent on the page: the panel still offers the card and QR with neutral colours; no page error', async () => {
        await p.goto(`${BASE}/harness-e2e-publish?mode=panel`, { waitUntil: 'domcontentloaded', timeout: 150000 }); await p.waitForSelector('[data-testid=share-card] svg', { timeout: 120000 });
        assert((await p.locator('[data-testid=share-card]').innerHTML()).includes('#1d4ed8'), 'neutral accent'); assert(errs.length === 0, errs.join('|'));
      });
      await ctx.close();
    }

    // ================================================================ VP-081..083 page-type filter in the picker
    {
      const ctx = await b.newContext({ viewport: { width: 1400, height: 1000 } }); await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
      await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test/, (r) => r.abort());
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => { if (!/Clerk|failed_to_load_clerk/.test(String(e))) errs.push(String(e).slice(0, 200)); });
      await p.route('**/api/assets/library**', (r) => { const k = new URL(r.request().url()).searchParams.get('kind'); json(r, { assets: k === 'video' ? [{ id: 'a1', kind: 'video', name: 'Launch video', url: 'https://cdn.test/launch.mp4' }] : [] }); });
      await p.route(/\/api\/landing-pages(\/[A-Za-z0-9_-]+)?(\/.*)?$/, (r) => json(r, r.request().method() === 'GET' && !new URL(r.request().url()).pathname.split('/')[3] ? { pages: [] } : { ok: true }));
      await p.goto(`${BASE}/harness-e2e`, { waitUntil: 'domcontentloaded', timeout: 150000 }); await p.waitForSelector('text=Video Pages', { timeout: 120000 });
      await p.click('button:has-text("New page")'); const dlg = p.getByRole('dialog', { name: 'Landing pages' }); await dlg.waitFor({ timeout: 30000 });
      await dlg.locator('button:has-text("Launch video")').waitFor({ timeout: 30000 }); await dlg.locator('button:has-text("Launch video")').first().click(); await dlg.locator('[data-picked-media]').waitFor({ timeout: 10000 });
      const sel = dlg.locator('select[aria-label="Page type"]'); const cards = () => dlg.locator('.grid button:has(.text-xs.font-bold)');
      await check(['VP-081', 'VP-082', 'VP-083'], 'the picker has a Page type filter naming Video sales letter, Product demonstration and Service proposal, and lists every design until one is chosen', async () => {
        const opts = await sel.locator('option').allTextContents(); for (const l of ['Video sales letter', 'Product demonstration', 'Service proposal']) assert(opts.some((o) => o.startsWith(l)), `no option ${l}: ${opts}`);
        assert(await sel.inputValue() === 'all', 'default'); const total = await cards().count(); assert(total > 30, 'total ' + total); results.pickerTotal = total;
      });
      for (const [vp, id, label] of [['VP-081', 'vsl', 'Video sales letter'], ['VP-082', 'demo', 'Product demonstration'], ['VP-083', 'proposal', 'Service proposal']]) {
        await check([vp], `choosing "${label}" shows only the designs of that type (at least one), every card is of that type (count matches the option)`, async () => {
          await sel.selectOption(id); await p.waitForTimeout(400); const n = await cards().count(); assert(n >= 1 && n < results.pickerTotal, `${label}: ${n} of ${results.pickerTotal}`);
          const optionText = (await sel.locator(`option[value="${id}"]`).textContent()) || ''; assert(optionText.includes(`(${n})`) || optionText.includes(String(n)), `option says "${optionText}" but ${n} cards`);
          await p.screenshot({ path: path.join(OUT, `browser-verify-picker-${id}.jpg`), type: 'jpeg', quality: 50 });
        });
      }
      await check(['VP-083'], 'a design chosen from the filtered list opens in the visual editor', async () => { await cards().first().click(); await p.waitForSelector('iframe', { timeout: 60000 }); });
      await check(['VP-081'], 'no page error in the picker run', async () => { assert(errs.length === 0, errs.join('|')); });
      await ctx.close();
    }
  } finally { await b.close(); }
  results.notTestable.push({ vp: 'VP-090', reason: 'Rules are evaluated in the visitor\'s browser after the lead is stored; real Clerk, a live database and a deployed site are not available here.' });
}
main().then(() => {
  const failed = results.checks.filter((c) => !c.ok);
  fs.writeFileSync(path.join(OUT, 'results-closeout.json'), JSON.stringify(results, null, 2));
  console.log(`\n${results.checks.length - failed.length}/${results.checks.length} passed`); process.exit(failed.length ? 1 : 0);
}).catch((e) => { console.error(e); process.exit(1); });
