// Video Outreach browser check 4: the face-framing checkbox in the recorder modal (Record step -> Camera).
// A real Chromium with a FAKE camera and microphone (Chromium's built-in test devices; --use-fake-device-for-media-stream). NOT tested: a real
// camera, a real face (the framing model needs a person in view; the fake camera shows a test pattern), and a finished recording being uploaded.
const L = require('./lib.cjs'); const { check, finish } = L.recorder('recorder');
(async () => {
  const b = await L.chromium.launch({ args: ['--no-proxy-server', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  for (const view of ['desktop', 'phone']) {
    const tag = `[${view}] `;
    const s = await L.openStudio(b, { view, draft: L.baseDraft({ video: null, sourceVideo: null }) });
    await s.ctx.grantPermissions(['camera', 'microphone'], { origin: L.BASE });
    const f = s.frame; const seen = [];
    s.page.on('response', (r) => { if (/selfie_segmenter|vision_wasm/.test(r.url())) seen.push([r.status(), r.url().split('/').pop()]); });
    await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(600);
    await f.locator('[data-editor-record="camera"]').click();
    const modal = f.locator('.modal-overlay, [data-recorder-modal], .recorder-modal').first();
    await f.locator('body').waitFor();
    await s.page.waitForTimeout(2500);
    // open the effects panel
    const fxBtn = f.locator('[data-action="toggle-effects"], button:has-text("Effects")').first();
    check(tag + 'the recorder modal opens with a live camera preview (fake camera)', (await f.locator('video').count()) > 0 && await f.evaluate(() => [...document.querySelectorAll('video')].some((v) => v.srcObject && v.srcObject.getVideoTracks().length > 0)), s.state.errors.join('|'));
    await fxBtn.click({ timeout: 5000 }).catch(() => {});
    await s.page.waitForTimeout(600);
    const box = f.locator('[data-fx-frame]');
    check(tag + 'Face framing checkbox is in the effects panel with its label', (await box.count()) === 1 && /Face framing/.test(await f.locator('[data-recorder-effects]').innerText()) && /Keep my face centred/.test(await f.locator('[data-recorder-effects]').innerText()));
    const was = await box.isChecked();
    check(tag + 'it starts off', was === false);
    await L.shotCard(s, '[data-recorder-effects]', 'recorder-face-framing-off', view);
    await box.check(); await s.page.waitForTimeout(4000);
    check(tag + 'ticking it starts the on-device person model (model + wasm requested and served)', seen.length >= 2 && seen.every((x) => x[0] === 200), JSON.stringify(seen));
    check(tag + 'the Effects button shows as active with only face framing on', await f.locator('[data-action="toggle-effects"]').evaluate((e) => e.classList.contains('active')));
    check(tag + 'the preview keeps playing after framing is switched on (a live video track is still attached)', await f.evaluate(() => [...document.querySelectorAll('video')].some((v) => v.srcObject && v.srcObject.getVideoTracks().some((t) => t.readyState === 'live'))));
    const saved = await f.evaluate(() => { const out = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/effect/i.test(k)) out[k] = localStorage.getItem(k); } return out; });
    check(tag + 'ticking it keeps it ticked after the panel redraws', await f.locator('[data-fx-frame]').isChecked());
    check(tag + 'the choice is saved on this device (recorder effects key has frame:true)', Object.values(saved).some((v) => /"frame":\s*true/.test(v)), JSON.stringify(saved));
    await L.shotCard(s, '[data-recorder-effects]', 'recorder-face-framing-on', view);
    await f.locator('[data-fx-frame]').uncheck(); await s.page.waitForTimeout(800);
    check(tag + 'unticking turns it off and saves frame:false', !(await f.locator('[data-fx-frame]').isChecked()) && Object.values(await f.evaluate(() => { const out = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/effect/i.test(k)) out[k] = localStorage.getItem(k); } return out; })).some((v) => /"frame":\s*false/.test(v)));
    check(tag + 'effects panel fits the screen (no horizontal overflow)', await f.evaluate(() => { const e = document.querySelector('[data-recorder-effects]'); const r = e.getBoundingClientRect(); return r.right <= window.innerWidth + 1 && r.left >= -1; }));
    check(tag + 'no page errors in the recorder', s.state.errors.length === 0, s.state.errors.join('|'));
    check(tag + 'nothing left the machine (recorder)', s.state.blocked.every((x) => /^api /.test(x)), JSON.stringify(s.state.blocked));
    await s.ctx.close();
  }
  await b.close();
  process.exit(finish() ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
