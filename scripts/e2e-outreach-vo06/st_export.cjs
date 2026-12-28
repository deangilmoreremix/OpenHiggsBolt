// The studio's own Export tab and Apply edits, end to end in real Chromium (stand-in storage; the render itself is the real renderer).
const S = require('./studio-lib.cjs'); const A = require('./an.cjs'); const fs = require('fs');
const OUT = '/tmp/claude-0/vo06c/out';
const overlay = { id: 'ov-1', kind: 'text', start: 0.5, end: 4, text: 'Hello Acme', color: '#FFFFFF', size: 5, background: true, left: 10, top: 10, width: 50, height: 14 };
const logo = { id: 'ov-2', kind: 'logo', start: 0, end: 6, src: 'https://cdn.standin.test/logo.png', left: 80, top: 5, width: 14, height: 14 };
const results = [];
const check = (n, ok, d = '') => { results.push({ n, ok: !!ok, d }); console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  [' + d + ']')); };
const openEdit = async (s, tab) => { const f = s.frame(); await f.locator('button:has(span:text-is("Record"))').first().click().catch(() => {}); await s.page.waitForTimeout(600); await f.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Edit').click()); await s.page.waitForTimeout(1500); await f.locator(`[data-tools-tab="${tab}"]`).click(); await s.page.waitForTimeout(600); return f; };
const busy = (f) => f.evaluate(() => { const t = document.body.innerText; const m = /(Rendering your edits[^\n]*|Applying edits[^\n]*|Finishing with FFmpeg[^\n]*|Edits applied[^\n]*|Stopped[^\n]*|Could not[^\n]*|The finishing[^\n]*|This browser cannot[^\n]*)/.exec(t); return m ? m[1] : ''; }).catch(() => '');
const waitDone = async (s, f, ms = 90000) => { const t = Date.now(); while (Date.now() - t < ms) { const b = await busy(f); if (/Edits applied|Stopped|Could not|failed|cannot|error/i.test(b)) return b; await s.page.waitForTimeout(500); } return 'timeout'; };
const download = async (s, f, name) => { await f.evaluate(() => { window.showSaveFilePicker = undefined; }); const [dl] = await Promise.all([s.page.waitForEvent('download', { timeout: 20000 }), f.locator('[data-edit-download]').click()]); const file = `${OUT}/${name}`; await dl.saveAs(file); return { file, suggested: dl.suggestedFilename() }; };

(async () => {
  const b = await S.launch();
  // 1) WebM 720p 24 fps, standard size, one text + one logo overlay.
  let s = await S.open(b, { draft: S.baseDraft({ edit: { overlays: [overlay, logo], output: { format: 'webm', resolution: '720p', fps: 24 } } }) });
  let f = await openEdit(s, 'export');
  check('Export tab shows the saved choice (WebM, 720p, 24 fps)', (await f.locator('[data-export-format="webm"]').getAttribute('class') || '').includes('primary') && (await f.locator('[data-export-resolution="720p"]').getAttribute('class')).includes('primary') && (await f.locator('[data-export-fps="24"]').getAttribute('class')).includes('primary'));
  const est = await f.locator('[data-export-estimate]').innerText(); console.log('estimate line:', est);
  check('estimate line gives the frame size, length and an upper size', /1280×720/.test(est) && /0:06/.test(est) && /up to about [\d.]+ (MB|KB)/.test(est), est);
  check('no download button before anything is rendered', (await f.locator('[data-edit-download]').count()) === 0);
  const before = new Set(s.state.requests);
  await f.locator('[data-edit-apply]').click();
  let seen = ''; const t0 = Date.now(); while (Date.now() - t0 < 4000) { seen = await busy(f); if (/Rendering/.test(seen)) break; await s.page.waitForTimeout(100); }
  check('progress is shown while rendering', /Rendering your edits|Applying edits/.test(seen), seen);
  // a second click while it runs must not start a second render
  const dbl = await f.evaluate(() => { const b = document.querySelector('[data-edit-apply]'); return { disabled: b.disabled }; });
  check('Apply is disabled while a render runs (no second job)', dbl.disabled === true, JSON.stringify(dbl));
  let end = await waitDone(s, f); console.log('end:', end);
  check('render finished and the edit was applied', /Edits applied/.test(end), end);
  check('exactly one upload (one render, one saved edit)', s.state.uploads === 1, String(s.state.uploads));
  const newReq = [...new Set(s.state.requests)].filter((x) => !before.has(x));
  check('a standard-size render loads no FFmpeg', !newReq.some((x) => /ffmpeg-core/.test(x)), JSON.stringify(newReq.filter((x) => /ffmpeg|wasm/.test(x))));
  await f.locator('[data-tools-tab="export"]').click().catch(() => {}); await s.page.waitForTimeout(500);
  check('a Download button appears after the render', (await f.locator('[data-edit-download]').count()) === 1);
  let d = await download(s, f, 'st-webm.webm'); let p = A.probe(d.file);
  console.log('downloaded', d.suggested, JSON.stringify(p));
  check('downloaded file is WebM VP9/Opus, 1280x720, 24 fps, about 6 s', p.v.codec === 'vp9' && p.a.codec === 'opus' && p.v.w === 1280 && p.v.h === 720 && p.v.fps === 24 && Math.abs(p.dur - 6) < 0.1, JSON.stringify(p));
  check('file name carries campaign, size and frame rate', /VO06-stand-in-720p-24fps\.webm$/.test(d.suggested), d.suggested);
  const logoBox = (() => { const W = 320, H = 180; const o = A.bbox(A.frame(d.file, 1, W, H), W, H, (R, G, B) => R > 200 && G < 110 && B > 60 && B < 170); return o && [o.left.toFixed(1), o.top.toFixed(1)]; })();
  check('logo overlay is at 83.1% / 5% in the downloaded file', logoBox && Math.abs(logoBox[0] - 83.1) < 1 && Math.abs(logoBox[1] - 5) < 1, JSON.stringify(logoBox));
  check('A/V sync: clap and flash both at 2.0 s', Math.abs(A.clapAudio(d.file) - 2) < 0.05 && Math.abs(A.flashVideo(d.file, 24, 150) - 2) < 0.05);
  const draftOf = async () => s.page.evaluate(() => JSON.parse(localStorage.getItem('outreach-draft-v1')));
  let dr = await draftOf(); check('the choice is saved in the draft', dr.edit.output.format === 'webm' && dr.edit.output.fps === 24, JSON.stringify(dr.edit.output));
  await s.page.close();

  // 2) Small file (FFmpeg) from the UI: FFmpeg is requested only now.
  s = await S.open(b, { draft: S.baseDraft({ edit: { overlays: [overlay], quality: 'small', output: { format: 'mp4', resolution: '720p', fps: 30 } } }) });
  f = await openEdit(s, 'export');
  const pre = [...new Set(s.state.requests)].filter((x) => /ffmpeg-core/.test(x));
  check('before Apply, FFmpeg has not been downloaded (Small file chosen)', pre.length === 0, JSON.stringify(pre));
  await f.locator('[data-edit-apply]').click(); const t1 = Date.now(); let sawFinish = false;
  while (Date.now() - t1 < 90000) { const bt = await busy(f); if (/Finishing with FFmpeg/.test(bt)) sawFinish = true; if (/Edits applied|Could not|failed/i.test(bt)) break; await s.page.waitForTimeout(300); }
  check('FFmpeg finishing step shown and the edit applied', sawFinish && /Edits applied/.test(await busy(f)), await busy(f));
  check('FFmpeg core requested only after Apply', [...new Set(s.state.requests)].some((x) => /ffmpeg-core\.wasm/.test(x)));
  await f.locator('[data-tools-tab="export"]').click().catch(() => {}); await s.page.waitForTimeout(500);
  d = await download(s, f, 'st-small.mp4'); p = A.probe(d.file); console.log('downloaded', d.suggested, JSON.stringify(p));
  check('Small file result is an H.264/AAC MP4 of the same length', p.v.codec === 'h264' && p.a.codec === 'aac' && Math.abs(p.dur - 6) < 0.1 && p.size < 400000, JSON.stringify(p));
  await s.page.close();

  // 3) Stop in the middle, then Try again.
  s = await S.open(b, { draft: S.baseDraft({ edit: { overlays: [overlay], output: { format: 'mp4', resolution: '1080p', fps: 60 } } }) });
  f = await openEdit(s, 'export');
  await f.locator('[data-edit-apply]').click();
  await s.page.waitForTimeout(2500);
  const stop = f.locator('[data-outreach-stop-bulk]'); check('a Stop button is offered while rendering', (await stop.count()) === 1);
  await stop.click(); await s.page.waitForTimeout(1500);
  const st = await busy(f); console.log('after stop:', st);
  check('Stop cancels the render and says so, nothing is uploaded', /Stopped/.test(st) && s.state.uploads === 0, st + ' uploads=' + s.state.uploads);
  const applyBtn = f.locator('[data-edit-apply]'); check('Apply edits is available again (retry)', !(await applyBtn.isDisabled()));
  await applyBtn.click(); end = await waitDone(s, f, 120000); console.log('retry end:', end);
  check('the retry renders and applies the edit', /Edits applied/.test(end) && s.state.uploads === 1, end + ' uploads=' + s.state.uploads);
  await s.page.close();
  fs.writeFileSync(OUT + '/st_export.json', JSON.stringify(results, null, 1));
  console.log(`\n${results.filter((r) => r.ok).length} passed, ${results.filter((r) => !r.ok).length} failed`);
  await b.close();
})().catch((e) => { console.error(e.stack.slice(0, 900)); process.exit(1); });
