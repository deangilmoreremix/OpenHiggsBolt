// Captures SmartAgentSDR (demo mode, sample data) as 2x textures + src/aifl/live-layout.json for the Ink Press template.
//   node capture.cjs [http://localhost:3999]
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const base = process.argv[2] || 'http://localhost:3999';
const out = path.join(__dirname, 'public/textures/live');

(async () => {
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1746 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => setInterval(() => {
    for (const e of document.querySelectorAll('a,button')) if (/Self-host it free/.test(e.textContent)) { let n = e; while (n.parentElement && n.parentElement.offsetHeight < 60) n = n.parentElement; n.style.display = 'none'; }
    const help = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '?'); if (help) help.style.display = 'none';
  }, 50));
  const page = await ctx.newPage();
  const go = async (route) => { await page.goto(base + route); await page.waitForTimeout(4500); };
  const shot = (file, clip) => page.screenshot({ path: path.join(out, file), ...(clip ? { clip } : {}) });
  const box = async (locator) => { const b = await locator.boundingBox(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
  const clipOf = (b) => ({ x: b.x, y: b.y, width: b.w, height: b.h });
  await page.goto(base + '/demo'); await page.waitForTimeout(3000);

  // 1. Funnel board: the card grid
  await go('/crm/pipeline');
  const all = page.locator('article');
  const found = [];
  for (let i = 0; i < await all.count(); i++) {
    const b = await box(all.nth(i));
    if (b.y > 0 && b.y + b.h <= 1700) found.push({ i, ...b, title: (await all.nth(i).innerText()).split('\n').find((t) => /^[A-Z][a-z]+ /.test(t)) || '' });
  }
  found.sort((a, b) => a.y - b.y || a.x - b.x);
  await shot('projects-full.png');
  const cards = [];
  for (const [n, c] of found.entries()) {
    const file = `card${n + 1}.png`;
    await all.nth(c.i).screenshot({ path: path.join(out, file) });
    cards.push({ file, x: c.x, y: c.y, w: c.w, h: c.h, title: c.title });
  }
  const si = await box(page.getByPlaceholder('Search leads'));
  const search = { x: si.x - 34, y: si.y - 6, w: si.w + 44, h: si.h + 12 };
  await shot('float-search.png', clipOf(search));
  await shot('float-filter.png', { x: 640, y: search.y, width: 430, height: search.h });
  await shot('float-section.png', { x: 400, y: 64, width: 380, height: 62 });
  await shot('nav.png', { x: 400, y: search.y - 4, width: 920, height: search.h + 8 });
  await page.addStyleTag({ content: 'article{visibility:hidden !important}' });
  await shot('projects-empty.png');

  // 2. a lead record: conversation and AI draft
  const target = cards.find((c) => /Victor/.test(c.title)) || cards[1];
  await go('/crm/pipeline');
  const href = await page.locator(`a[title="${target.title}"]`).first().getAttribute('href').catch(() => null);
  await page.getByText(target.title, { exact: true }).first().click();
  await page.waitForTimeout(3500);
  const record = href || new URL(page.url()).pathname;
  await go(record.startsWith('/crm/records') ? record : page.url().replace(base, ''));
  const draft = page.locator('textarea').first();
  await draft.waitFor();
  await shot('detail-full.png');
  await shot('wbr-full.png', { x: 0, y: 0, width: 1920, height: 1080 });
  // message bubbles + the draft card are the rows that fly in
  const rows = await page.evaluate(() => {
    const bubbles = [...document.querySelectorAll('div,p')].filter((e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.x > 390 && r.x < 700 && r.width > 250 && r.width < 800 && r.height > 40 && r.height < 200 && parseFloat(s.borderTopLeftRadius) >= 10; });
    return bubbles.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  });
  const d = await box(draft);
  // one block per written line of the draft
  const blocks = await draft.evaluate((t) => {
    const s = getComputedStyle(t); const r = t.getBoundingClientRect();
    const lh = parseFloat(s.lineHeight); const pl = parseFloat(s.paddingLeft); const pt = parseFloat(s.paddingTop);
    const probe = document.createElement('div');
    probe.style.cssText = `position:absolute;visibility:hidden;white-space:pre-wrap;word-wrap:break-word;width:${t.clientWidth - pl * 2}px;font:${s.font};line-height:${s.lineHeight};letter-spacing:${s.letterSpacing}`;
    probe.textContent = t.value; document.body.appendChild(probe);
    const n = Math.round(probe.offsetHeight / lh); probe.remove();
    return Array.from({ length: n }, (_, i) => ({ x: r.x + pl, y: r.y + pt + i * lh, w: t.clientWidth - pl * 2, h: lh, tag: 'li' }));
  });
  const draftBox = { x: d.x - 20, y: d.y - 50, w: d.w + 40, h: 260 };

  // 3. the approval queue: rows stack up, KPI tiles for the outro
  await go('/crm/actions');
  const trs = page.locator('tbody tr');
  await page.addStyleTag({ content: 'tbody tr:nth-child(n+6){visibility:hidden !important}' });
  await shot('papers-full.png');
  const papers = [];
  for (let i = 0; i < 5; i++) {
    const b = await box(trs.nth(i));
    await shot(`paper${i + 1}.png`, clipOf(b));
    papers.push(b);
  }
  await shot('float-stats.png', { x: 400, y: 146, width: 1376, height: 176 });
  const hero = await browser.newPage({ viewport: { width: 1920, height: 1746 }, deviceScaleFactor: 4, storageState: await ctx.storageState() });
  await hero.goto(base + '/crm/pipeline'); await hero.waitForTimeout(4500);
  await hero.locator('article').filter({ hasText: target.title }).first().screenshot({ path: path.join(out, 'card-hero.png') });
  await browser.close();

  const layout = {
    pageW: 1920,
    projects: { pageH: 1746, cards, search, target: cards.indexOf(target) },
    detail: { pageH: 1746, rows: [rows[0], { x: 1232, y: 48, w: 540, h: 84 }, { x: 1232, y: 200, w: 540, h: 68 }, { x: 1240, y: 300, w: 532, h: 210 }, { x: 1240, y: 1668, w: 532, h: 50 }], draft: draftBox },
    wbr: { pageH: 1080, blocks, draft: draftBox },
    papers: { pageH: 1746, cards: papers },
  };
  fs.writeFileSync(path.join(__dirname, 'src/aifl/live-layout.json'), JSON.stringify(layout, null, 1));
  console.log(JSON.stringify({ target: target.title, cards: cards.map((c) => c.title), rows: layout.detail.rows.length, blocks: blocks.length, search, draftBox }));
})();
