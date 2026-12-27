// Records the SmartAgentSDR walkthrough for video/studio-demos. SmartAgentSDR is its own app (apps/agentsdr), so it is not
// part of the studio-demos Playwright run: start it in demo mode with sample data (bun run db:seed:demo), then
//   node e2e/marketing-demos/studios/agentsdr-capture.cjs [http://localhost:3999]
// It writes rec.webm, open.png, result.png and meta.json to video/studio-demos/public/studios/agentsdr/.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const base = process.argv[2] || 'http://localhost:3999';
const out = path.resolve(__dirname, '../../../video/studio-demos/public/studios/agentsdr');
const size = { width: 1920, height: 1080 };

const overlay = () => {
  setInterval(() => {
    if (!document.body) return;
    // the upstream demo banner advertises the upstream project, not this product
    for (const e of document.querySelectorAll('a,button')) if (/Self-host it free/.test(e.textContent)) { let n = e; while (n.parentElement && n.parentElement.offsetHeight < 60) n = n.parentElement; n.style.visibility = 'hidden'; }
    if (!document.getElementById('_cur')) { const d = document.createElement('div'); d.id = '_cur'; d.style.cssText = 'position:fixed;left:960px;top:540px;z-index:2147483647;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;background:rgba(34,211,238,.35);border:3px solid #22d3ee;pointer-events:none'; document.body.appendChild(d); }
  }, 100);
  addEventListener('mousemove', (e) => { const c = document.getElementById('_cur'); if (c) { c.style.left = `${e.clientX}px`; c.style.top = `${e.clientY}px`; } }, true);
};

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const prep = await browser.newContext();
  const q = await prep.newPage();
  await q.goto(`${base}/demo`); await q.waitForTimeout(3000);
  const storageState = await prep.storageState();
  await prep.close();
  const ctx = await browser.newContext({ viewport: size, storageState, recordVideo: { dir: path.join(out, '_raw'), size } });
  await ctx.addInitScript(overlay);
  const t0 = Date.now();
  const now = () => (Date.now() - t0) / 1000;
  const page = await ctx.newPage();
  await page.goto(`${base}/analytics`); await page.waitForTimeout(3500);
  const startAt = now();
  await page.screenshot({ path: path.join(out, 'open.png') });
  const steps = [];
  const click = async (selector, caption) => {
    const target = page.locator(selector).first();
    await target.waitFor({ state: 'visible', timeout: 10000 });
    const b = await target.boundingBox();
    await page.mouse.move(b.x + Math.min(b.width / 2, 220), b.y + b.height / 2, { steps: 30 });
    await page.waitForTimeout(900); // long enough for the tooltip
    const t = now();
    await page.mouse.down(); await page.mouse.up();
    await page.waitForTimeout(3800);
    steps.push({ t, tEnd: t + 3, kind: 'click', bbox: { x: b.x, y: b.y, w: b.width, h: b.height }, caption });
  };
  await click("a[href='/leads']", 'Every lead and company in one place');
  await click("[role=tab]:has-text('Companies'), button:has-text('Companies')", 'See the same people by employer');
  await page.goto(`${base}/outreach/campaigns`); await page.waitForTimeout(2000);
  await click('text=Series B founders', 'Send email sequences from your mailboxes');
  await page.goto(`${base}/crm/pipeline`); await page.waitForTimeout(3000);
  await click("button:has-text('Channel')", 'Track every deal on the pipeline board');
  await page.keyboard.press('Escape');
  await click("a[href='/crm/meetings']", 'Meetings from your calendar, in the CRM');
  await click("a[href='/crm/actions']", 'Your daily queue of replies to approve');
  await click('tbody tr >> nth=1', 'Open a lead to review the AI draft');
  await page.waitForTimeout(1500);
  const resultAt = now();
  await page.screenshot({ path: path.join(out, 'result.png') });
  const draft = await page.locator("button:has-text('Approve & send')").first().boundingBox({ timeout: 8000 });
  await page.waitForTimeout(2500);
  const videoSec = now();
  const video = page.video();
  await ctx.close();
  await video.saveAs(path.join(out, 'rec.webm'));
  await browser.close();
  fs.rmSync(path.join(out, '_raw'), { recursive: true, force: true });
  const meta = {
    id: 'agentsdr', name: 'SmartAgentSDR', tagline: 'An AI sales rep for your pipeline',
    video: 'studios/agentsdr/rec.webm', videoSec, startAt, open: 'studios/agentsdr/open.png', result: 'studios/agentsdr/result.png',
    // the draft reply panel: the "Approve & send" button and the text above it
    resultBox: { x: Math.max(0, draft.x - 200), y: Math.max(0, draft.y - 420), w: 640, h: 470 },
    resultAt, resultCaption: 'AI drafts the reply. Auto send is your call.', captionMode: 'steps', steps,
  };
  fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify(meta, null, 2));
  console.log(JSON.stringify({ videoSec, resultAt, draft, steps: steps.length }));
})();
