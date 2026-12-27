// Records the AI Micro Drama, SmartChat and SmartReports walkthroughs for video/studio-demos, writing the same capture files the other
// studios use (rec.webm, open.png, result.png, meta.json). All three use sample content and call no paid provider:
//   microdrama    the local app with the demo bypass flags (docs/vsl/deep-dive/README.md); /api/microdrama is mocked here
//   smartchat     apps/openchatcut run with vite, its model base URL pointed at smart-fake-model.cjs (scripted replies)
//   smartreports  apps/smartreports run with next, seeded with one made-up audit (smart-seed-report.cjs), with the SmartVideo theme
//   node e2e/marketing-demos/studios/smart-captures.cjs <microdrama|smartchat|smartreports> <base url>
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../../..');
const [id, base] = process.argv.slice(2);
const out = path.join(root, 'video/studio-demos/public/studios', id);
const size = { width: 1920, height: 1080 };
const clip = (name) => path.join(root, 'public/media/minimax-h3/videos', name);

const overlay = () => {
  setInterval(() => {
    if (!document.body) return;
    if (!document.getElementById('_hide')) { const s = document.createElement('style'); s.id = '_hide'; s.textContent = 'nextjs-portal{display:none!important}'; document.head.appendChild(s); }
    if (!document.getElementById('_cur')) { const d = document.createElement('div'); d.id = '_cur'; d.style.cssText = 'position:fixed;left:960px;top:540px;z-index:2147483647;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;background:rgba(34,211,238,.35);border:3px solid #22d3ee;pointer-events:none'; document.body.appendChild(d); }
  }, 100);
  addEventListener('mousemove', (e) => { const c = document.getElementById('_cur'); if (c) { c.style.left = `${e.clientX}px`; c.style.top = `${e.clientY}px`; } }, true);
};

const STUDIOS = {
  microdrama: {
    name: 'AI Micro Drama', tagline: 'One story idea, one short drama',
    resultCaption: 'A finished drama to play and download (sample video)',
    async prepare(ctx) {
      const video = fs.readFileSync(clip('bamboo-forest-wuxia-mystery.webm'));
      await ctx.addCookies([{ name: '__e2e_auth_bypass', value: '1', url: base }]);
      await ctx.addInitScript(() => localStorage.setItem('muapi_key', 'demo-key'));
      await ctx.route('**/sample-drama.webm', (r) => r.fulfill({ contentType: 'video/webm', body: video }));
      let started = 0;
      const stages = [[10, 'Writing the story'], [28, 'Designing the characters'], [40, 'Planning the storyboard'], [52, 'Making portraits'], [66, 'Generating frames'], [80, 'Generating clips']];
      await ctx.route('**/api/microdrama/**', (r) => {
        if (r.request().method() === 'POST') { started = Date.now(); return r.fulfill({ json: { job_id: 'sample-drama-1' } }); }
        const i = Math.floor((Date.now() - started) / 1500);
        if (i >= stages.length) return r.fulfill({ json: { id: 'sample-drama-1', status: 'completed', progress: 100, video_url: `${base}/sample-drama.webm`, log: ['Sample run: every step is mocked'] } });
        const [progress, message] = stages[i];
        return r.fulfill({ json: { id: 'sample-drama-1', status: 'running', progress, message, log: stages.slice(0, i + 1).map((s) => s[1]) } });
      });
    },
    async open(page) { await page.goto(`${base}/studio/microdrama`); await page.locator('#md-prompt-textarea').waitFor({ timeout: 120000 }); await page.waitForTimeout(2500); },
    async run({ page, click, type }) {
      await type('#md-prompt-textarea', 'A swordswoman waits in a snowy bamboo forest to hand an old friend a letter', 'Type one story idea');
      await click('#md-style-btn', 'Pick one of five visual styles', 1800);
      await page.keyboard.press('Escape'); await page.mouse.click(300, 400);
      await click('#md-ratio-btn', 'Choose 16:9, 9:16 or 1:1', 1500);
      await page.mouse.click(300, 400);
      await click('button:has-text("Generate")', 'Generate: it runs on your own MuAPI key', 4500);
      await page.locator('[data-result-card] video').waitFor({ timeout: 30000 });
      await page.waitForTimeout(3500);
      return page.locator('[data-result-card]').first();
    },
  },
  smartchat: {
    name: 'SmartChat', tagline: 'Describe the edit, then fine-tune it',
    resultCaption: 'Your edit on a timeline (sample agent replies)',
    async prepare() {},
    async open(page) {
      await page.goto(`${base}/`);
      await page.getByRole('button', { name: 'New Project' }).click({ timeout: 90000 });
      await page.locator('textarea').first().waitFor({ timeout: 90000 });
      await page.locator('input[type=file]').first().setInputFiles(clip('black-and-gold-perfume-commercial.webm'));
      await page.getByText('black-and-gold', { exact: false }).first().waitFor({ timeout: 30000 });
      await page.waitForTimeout(4000);
      const dismiss = page.getByText('These capabilities are not configured').locator('..').locator('button').last();
      await dismiss.click({ timeout: 3000 }).catch(() => {});
    },
    async run({ page, click, type }) {
      await type('textarea >> nth=0', 'Put my perfume clip on the timeline and add the title "Sample product film"', 'Say what you want in plain words');
      await click('button[aria-label^="Send"], button[title^="Send"]', 'The agent reads the project and edits the timeline', 7000);
      await page.getByText('Play it back', { exact: false }).first().waitFor({ timeout: 40000 });
      await page.waitForTimeout(2000);
      await page.mouse.click(1717, 620); // zoom the timeline to fit
      await page.waitForTimeout(1500);
      await page.mouse.click(760, 800); // deselect
      await click('button[aria-label^="Play"], button[title^="Play"]', 'Play it back, then adjust anything by hand', 4500);
      return null;
    },
    resultBox: { x: 1000, y: 40, w: 920, h: 700 },
  },
  smartreports: {
    name: 'SmartReports', tagline: 'Local business audits you can export',
    resultCaption: 'Export as PDF, Word, PowerPoint or Excel (sample data)',
    async prepare(ctx) {
      const css = fs.readFileSync(path.join(root, 'apps/smartreports-brand/theme/theme.css'), 'utf8');
      await ctx.addInitScript((text) => {
        const add = () => { if (!document.getElementById('_theme') && document.head) { const s = document.createElement('style'); s.id = '_theme'; s.textContent = text; document.head.appendChild(s); } };
        setInterval(add, 50); addEventListener('DOMContentLoaded', add);
      }, css);
    },
    async open(page) { await page.goto(`${base}/audits`); await page.getByText('Sample Bakery Co.').first().waitFor({ timeout: 90000 }); await page.waitForTimeout(2500); },
    async run({ page, click, scroll }) {
      await click('text=View Report', 'Open a saved audit (a made-up business)', 4000);
      await page.getByText(/key metrics/i).first().waitFor({ timeout: 90000 });
      await scroll(520, 'Grade, key numbers, gaps and next steps');
      await scroll(560);
      await scroll(-1400);
      await click('button:has-text("PPTX")', 'Download it as a client-ready file', 4500);
      return null;
    },
  },
};

(async () => {
  const studio = STUDIOS[id];
  if (!studio || !base) throw new Error('usage: smart-captures.cjs <microdrama|smartchat|smartreports> <base url>');
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: size, recordVideo: { dir: path.join(out, '_raw'), size }, acceptDownloads: true });
  await ctx.addInitScript(overlay);
  await studio.prepare(ctx);
  const t0 = Date.now();
  const now = () => (Date.now() - t0) / 1000;
  const page = await ctx.newPage();
  await studio.open(page);
  const startAt = now();
  await page.screenshot({ path: path.join(out, 'open.png') });
  await page.waitForTimeout(1200);
  const steps = [];
  const approach = async (selector) => {
    const target = page.locator(selector).first();
    await target.waitFor({ state: 'visible', timeout: 30000 });
    const b = await target.boundingBox();
    await page.mouse.move(b.x + Math.min(b.width / 2, 220), b.y + b.height / 2, { steps: 30 });
    await page.waitForTimeout(500);
    return b;
  };
  const bbox = (b) => ({ x: b.x, y: b.y, w: b.width, h: b.height });
  const helpers = {
    page,
    click: async (selector, caption, after = 2500) => {
      const b = await approach(selector);
      const t = now();
      await page.mouse.down(); await page.mouse.up();
      await page.waitForTimeout(after);
      steps.push({ t, tEnd: t + Math.min(3, after / 1000), kind: 'click', bbox: bbox(b), caption });
    },
    type: async (selector, text, caption) => {
      const b = await approach(selector);
      await page.mouse.down(); await page.mouse.up();
      const t = now();
      await page.keyboard.type(text, { delay: 45 });
      steps.push({ t, tEnd: now(), kind: 'type', bbox: bbox(b), caption });
      await page.waitForTimeout(700);
    },
    scroll: async (dy, caption) => {
      const t = now();
      await page.mouse.move(1100, 600, { steps: 10 });
      for (let i = 0; i < 20; i++) { await page.mouse.wheel(0, dy / 20); await page.waitForTimeout(50); }
      await page.waitForTimeout(2200);
      if (caption) steps.push({ t, tEnd: t + 6, kind: 'click', caption, bbox: { x: 523, y: 150, w: 900, h: 800 } });
    },
  };
  const resultEl = await studio.run(helpers);
  await page.mouse.move(960, 500, { steps: 15 });
  await page.waitForTimeout(800);
  const resultAt = now();
  await page.screenshot({ path: path.join(out, 'result.png') });
  const box = studio.resultBox ?? (resultEl ? bbox(await resultEl.boundingBox()) : undefined);
  await page.waitForTimeout(2500);
  const videoSec = now();
  const video = page.video();
  await ctx.close();
  await video.saveAs(path.join(out, 'rec.webm'));
  await browser.close();
  fs.rmSync(path.join(out, '_raw'), { recursive: true, force: true });
  const meta = {
    id, name: studio.name, tagline: studio.tagline, video: `studios/${id}/rec.webm`, videoSec, startAt,
    open: `studios/${id}/open.png`, result: `studios/${id}/result.png`, resultBox: box, resultAt,
    resultCaption: studio.resultCaption, captionMode: 'steps', steps,
  };
  fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify(meta, null, 2));
  console.log(JSON.stringify({ id, startAt, videoSec, resultAt, steps: steps.length }));
})().catch((e) => { console.error(e); process.exit(1); });
