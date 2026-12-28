import { chromium } from '/tmp/claude-0/ohb-vo06-b/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const B = 'http://localhost:3236';
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--host-resolver-rules=MAP sb.test 127.0.0.1', '--ignore-certificate-errors', '--no-proxy-server', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1500, height: 1000 } }); const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('PAGEERR', e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) console.log('CONSOLE', m.text().slice(0, 200)); });
await page.route('https://unpkg.com/@ffmpeg/core@0.12.6/**', (route) => { const f = route.request().url().split('/').pop(); route.fulfill({ path: `ffcore/${f}`, contentType: f.endsWith('wasm') ? 'application/wasm' : 'text/javascript', headers: { 'access-control-allow-origin': '*' } }); });

await page.addInitScript(() => { localStorage.setItem('smartvideo-outreach-onboarding-v1:guest', JSON.stringify({ step: 5, goal: 'personal', completedAt: new Date().toISOString(), firstVideo: 'made' })); if (!localStorage.getItem('outreach-draft-v1')) localStorage.setItem('outreach-draft-v1', JSON.stringify({ name: 'VO06 test', video: { url: `${location.origin}/files/clip.mp4`, duration: 8, hasAudio: true, type: 'video/mp4', width: 640, height: 360 } })); });
await page.goto(`${B}/video-outreach-app/`); await page.waitForTimeout(2000);
await page.getByText('Continue', { exact: true }).first().click(); await page.waitForTimeout(1500);
await page.getByText('Record', { exact: true }).first().click(); await page.waitForTimeout(1500);
await page.locator('[data-editor-tool="trim"]').click(); await page.waitForTimeout(2500);
const q = (s) => page.locator(s);
const log = (...a) => console.log(...a);
log('tabs', await page.evaluate(() => [...document.querySelectorAll('[data-tools-tab]')].map((b) => b.dataset.toolsTab).join(',')));
// ---- video details (MediaInfo) on the imported clip
await q('[data-video-details-read]').click(); await page.waitForTimeout(2500);
const rows = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-detail]')].map((d) => [d.dataset.detail, d.textContent])));
log('details', JSON.stringify(rows));
fs.writeFileSync('details-ui.json', JSON.stringify(rows, null, 1));
await page.screenshot({ path: 'edit-details.png' });

const flag = async () => page.evaluate(() => ({ undo: !document.querySelector('[data-edit-undo]')?.disabled, redo: !document.querySelector('[data-edit-redo]')?.disabled }));
const parts = async () => page.evaluate(() => [...document.querySelectorAll('[data-split-part]')].map((r) => r.textContent.replace(/\s+/g, ' ').slice(0, 60)));

const setRange = async (sel, v) => { await q(sel).evaluate((el, val) => { el.value = String(val); el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); }, v); await page.waitForTimeout(250); };
await page.waitForSelector('[data-edit-next-frame]');
for (let i = 0; i < 50; i += 1) await q('[data-edit-next-frame]').click();   // playhead at 2.00 s
await page.waitForTimeout(400);
log('playhead', await q('[data-edit-frame]').textContent());
await q('[data-tools-tab="audio"]').click(); await page.waitForTimeout(500);
await q('[data-voiceover-file]').setInputFiles('files/vo.wav'); await page.waitForTimeout(3000);
log('voiceover rows', await q('[data-voiceover-row]').count(), (await q('[data-voiceover-row]').first().textContent()).slice(0, 80));
await setRange('[data-audio-volume]', 0.8);
await setRange('[data-finish-mute-from]', 6); await setRange('[data-finish-mute-to]', 7);
await q('[data-finish-mute-add]').click(); await page.waitForTimeout(300);
await q('[data-tools-tab="look"]').click(); await page.waitForTimeout(500);
await setRange('[data-finish-speed]', 1.25);
log('history', JSON.stringify(await flag()));
await q('[data-edit-apply]').scrollIntoViewIfNeeded();
const t0 = Date.now(); await q('[data-edit-apply]').click();
await page.waitForFunction(() => /Edits applied|Stopped|could not|failed|went wrong/i.test(document.body.innerText), null, { timeout: 280000 }).catch(() => {});
log('apply took ms', Date.now() - t0);
log('status:', (await page.evaluate(() => document.body.innerText.match(/(Edits applied[^\n]*|[^\n]*(could not|failed|went wrong)[^\n]*)/i)?.[0])));
const draft = await page.evaluate(() => JSON.parse(localStorage.getItem('outreach-draft-v1')));
log('draft.video', JSON.stringify(draft.video), 'sourceVideo kept:', JSON.stringify(draft.sourceVideo?.url));
await browser.close();
