// VO-06 review fixes, driven through the real studio in real Chromium (host page, Supabase storage, media are STAND-INS; the export render is real):
//   1. an uploaded intro / outro clip survives opening a saved campaign BEFORE the editor tools have loaded (the open saves the draft)
//   2. the "Download edited video" button of campaign A is not offered, and cannot download A's video, after campaign B is opened
//   3. Stop releases the export guard so Apply works again immediately (retry), and the retry finishes
// Needs the synthetic fixtures (bash scripts/e2e-outreach-vo06/make-assets.sh) and the studio served on PORT (scripts/e2e-outreach/serve.cjs).
//   BASE=http://127.0.0.1:3222 OV_OUT=<dir> node scripts/e2e-outreach-vo06/review-fixes.cjs
const fs = require('fs'); const path = require('path');
process.env.OV_ASSETS = process.env.OV_ASSETS || '/tmp/claude-0/vo06w/assets';
const L = require('../e2e-outreach/lib.cjs'); const W = require('./workflow-lib.cjs'); const A = require('./an.cjs');
const OUT = process.env.OV_OUT || '/tmp/claude-0/vo06-review'; fs.mkdirSync(OUT, { recursive: true });
const results = []; const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail: ok ? '' : String(detail) }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? '  [' + detail + ']' : ''}`); };
const V = { url: 'https://cdn.standin.test/src_clap.mp4', duration: 6, hasAudio: true, type: 'upload', width: 1280, height: 720 };
const V2 = { ...V, url: 'https://cdn.standin.test/src_clap.mp4?b' }; // another source recording (the same synthetic clip under another address)
const clip = (name) => ({ src: 'https://cdn.standin.test/src_clap.mp4?' + name, duration: 6, name }); // the same synthetic 6 s clip, told apart by the query
const campaign = (id, name, video, edit) => L.baseDraft({ name, video, sourceVideo: video, campaign: { id, links: [] }, edit });
const A_DRAFT = campaign('ca', 'Campaign A', V, { trimStart: 0.5, trimEnd: 5.5, before: clip('intro-a'), after: clip('outro-a'), output: { format: 'mp4', resolution: '720p', fps: 30 } });
const B_DRAFT = campaign('cb', 'Campaign B', V2, { trimStart: 1, trimEnd: 5, output: { format: 'mp4', resolution: '720p', fps: 30 } });
const busy = (f) => f.evaluate(() => /(Edits applied|Stopped|Could not|failed|cannot)[^\n]*/i.exec(document.body.innerText)?.[0] || '').catch(() => '');
const waitMsg = async (s, ms = 240000) => { const t = Date.now(); while (Date.now() - t < ms) { const m = await busy(s.frame); if (m) return m; await s.page.waitForTimeout(500); } return 'timeout'; };
const openEditorExport = async (s) => {
  await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(800);
  const tab = s.frame.locator('[data-tools-tab="export"]');
  if (!(await tab.count())) { await s.frame.locator('[data-editor-tool="trim"]').click(); await s.page.waitForTimeout(2000); } // the Edit panel stays open from one campaign to the next: click it only when it is closed
  if (!(await tab.count())) { await s.page.screenshot({ path: path.join(OUT, 'debug-no-export-tab.png') }); console.log('DEBUG tabs:', await s.frame.evaluate(() => [...document.querySelectorAll('[data-tools-tab],[data-editor-tool]')].map((e) => e.dataset.toolsTab || e.dataset.editorTool).join(',')), '| text:', (await s.frame.evaluate(() => document.body.innerText)).slice(0, 400).replace(/\n/g, ' / ')); }
  await tab.click(); await s.page.waitForTimeout(500);
};
const toVideos = (s) => s.frame.evaluate(() => { [...document.querySelectorAll('button')].find((b) => b.title === 'Videos')?.click(); });
const openCampaign = async (s, id) => { await toVideos(s); await s.page.waitForTimeout(500); await s.frame.locator(`[data-library-item="${id}"] button:has-text("Open")`).click(); await s.page.waitForTimeout(1200); };
const stored = (s) => s.page.evaluate(() => ({ draft: JSON.parse(localStorage.getItem('outreach-draft-v1') || 'null'), lib: JSON.parse(localStorage.getItem('outreach-library-v1') || '{}') }));

(async () => {
  const b = await L.chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--no-proxy-server'] });
  const s = await L.openStudio(b, { draft: B_DRAFT }); // a complete draft: the studio resumes at the later steps, so the editor tools are NOT loaded yet
  const net = W.installNet(s.ctx);
  const now = Date.now();
  await s.page.evaluate(([a, bb, t]) => { localStorage.setItem('outreach-library-v1', JSON.stringify({ ca: { savedAt: t, draft: a }, cb: { savedAt: t - 1000, draft: bb } })); }, [A_DRAFT, B_DRAFT, now]);
  await L.reopen(s); await s.page.waitForTimeout(1000);

  // 1. open campaign A before any editor tool has loaded. The editor's own chunk is held back, so it cannot load and the save is the one made while
  //    the tools are still missing (without this the next save, once the editor has loaded, would put the clips back and hide the problem).
  const BLOCK = /EditorTools-[\w-]+\.js|videoEdit-[\w-]+\.js/; const block = (r) => r.abort();
  await s.ctx.route(BLOCK, block);
  await openCampaign(s, 'ca');
  let st = await stored(s);
  check('1. opening saved campaign A before the editor loaded keeps its uploaded INTRO clip (draft)', st.draft?.edit?.before?.src === 'https://cdn.standin.test/src_clap.mp4?intro-a', JSON.stringify(st.draft?.edit?.before));
  check('1. ... and its OUTRO clip (draft)', st.draft?.edit?.after?.src === 'https://cdn.standin.test/src_clap.mp4?outro-a', JSON.stringify(st.draft?.edit?.after));
  check('1. ... and the saved library copy of A still has both clips', st.lib.ca?.draft?.edit?.before?.src && st.lib.ca?.draft?.edit?.after?.src, JSON.stringify([st.lib.ca?.draft?.edit?.before, st.lib.ca?.draft?.edit?.after]));
  await s.ctx.unroute(BLOCK, block); await L.reopen(s); await s.page.waitForTimeout(1000);
  await openCampaign(s, 'ca');
  st = await stored(s);
  check('1. after the editor can load again the clips are still there, and the editor shows them', st.draft?.edit?.before?.src && st.draft?.edit?.after?.src);

  // 2. export A, then open B
  await openEditorExport(s);
  check('2. no download button before anything is rendered', (await s.frame.locator('[data-edit-download]').count()) === 0);
  await s.frame.locator('[data-edit-apply]').click();
  const msgA = await waitMsg(s); await s.frame.locator('[data-tools-tab="export"]').click().catch(() => {}); await s.page.waitForTimeout(500);
  check('2. campaign A rendered ("Edits applied")', /Edits applied/.test(msgA), msgA);
  check('2. A shows "Download edited video"', (await s.frame.locator('[data-edit-download]').count()) === 1);
  await s.frame.evaluate(() => { window.showSaveFilePicker = undefined; });
  const [dlA] = await Promise.all([s.page.waitForEvent('download', { timeout: 20000 }), s.frame.locator('[data-edit-download]').click()]);
  const fileA = path.join(OUT, 'review-A.mp4'); await dlA.saveAs(fileA); const pA = A.probe(fileA);
  check('2. A\'s download is a playable video of about A\'s length (intro 6 s + 5 s + outro 6 s = 17 s)', Math.abs(pA.dur - 17) < 0.6, JSON.stringify(pA));
  await openCampaign(s, 'cb');
  await openEditorExport(s);
  check('2. after opening campaign B there is NO "Download edited video" (A\'s file is not offered in B)', (await s.frame.locator('[data-edit-download]').count()) === 0, String(await s.frame.locator('[data-edit-download]').count()));
  await s.frame.locator('[data-edit-apply]').click();
  const msgB = await waitMsg(s); await s.frame.locator('[data-tools-tab="export"]').click().catch(() => {}); await s.page.waitForTimeout(500);
  check('2. campaign B rendered', /Edits applied/.test(msgB), msgB);
  const [dlB] = await Promise.all([s.page.waitForEvent('download', { timeout: 20000 }), s.frame.locator('[data-edit-download]').click()]);
  const fileB = path.join(OUT, 'review-B.mp4'); await dlB.saveAs(fileB); const pB = A.probe(fileB);
  check('2. B\'s download is B\'s video (4 s trim), not A\'s', Math.abs(pB.dur - 4) < 0.4, JSON.stringify(pB));
  // switching back to A also drops B's
  await openCampaign(s, 'ca'); await openEditorExport(s);
  check('2. switching back to A does not offer B\'s file either', (await s.frame.locator('[data-edit-download]').count()) === 0);

  // 3. Stop, then retry at once (a bigger output so the render is still running when Stop is pressed)
  await s.frame.locator('[data-export-resolution="1080p"]').click(); await s.frame.locator('[data-export-fps="60"]').click(); await s.page.waitForTimeout(500);
  await s.frame.locator('[data-edit-apply]').click(); await s.page.waitForTimeout(2500);
  const stop = s.frame.locator('[data-outreach-stop-bulk]');
  const hadStop = (await stop.count()) === 1; if (hadStop) await stop.click(); await s.page.waitForTimeout(1500);
  const afterStop = await busy(s.frame);
  check('3. Stop cancels the export and says so', hadStop && /Stopped/.test(afterStop), `${hadStop} ${afterStop}`);
  check('3. Apply edits is available again straight away (guard released)', !(await s.frame.locator('[data-edit-apply]').isDisabled()));
  await s.frame.locator('[data-edit-apply]').click();
  const retry = await waitMsg(s); check('3. the retry runs and finishes', /Edits applied/.test(retry), retry);
  check('no page errors', s.state.errors.length === 0, s.state.errors.join('|'));
  check('requests are redacted (no query strings kept) and bounded', s.state.requests.length <= 5000 && s.state.requests.every((u) => !/[?#]/.test(u)), String(s.state.requests.find((u) => /[?#]/.test(u))));
  net.close(); await b.close();
  const failed = results.filter((r) => !r.ok).length;
  fs.writeFileSync(path.join(OUT, `review-fixes-${process.env.OV_LABEL || 'run'}.json`), JSON.stringify({ ranAt: new Date().toISOString(), note: 'Real Chromium against the built studio; host page, Supabase storage and media are STAND-INS; the export render is real.', passed: results.length - failed, failed, results }, null, 1));
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e.stack || e); process.exit(2); });
