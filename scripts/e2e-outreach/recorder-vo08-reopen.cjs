// VO-08 review fix, in a real Chromium against the BUILT studio: the experimental eye adjustment must be OFF again every time the full-screen
// recorder is reopened WITHOUT reloading the page. Enable it, close the recorder, reopen it, and check: the badge and the switch are off, the
// camera stream is built without the correction, and no further face model request is made until a fresh opt-in.
//   OV_BUILD=<studio build> PORT=3222 node scripts/e2e-outreach/serve.cjs &
//   NODE_PATH=<node_modules with playwright> OV_MODEL=<face_landmarker.task> node scripts/e2e-outreach/recorder-vo08-reopen.cjs
// STAND-INS: Chromium's fake camera (a test pattern: no face, which does not matter for consent), host page and storage as in lib.cjs, the face model served from disk. Not a real person.
const fs = require('fs');
const L = require('./lib.cjs'); const { check, finish } = L.recorder('vo-08-recorder-reopen');
const MODEL = process.env.OV_MODEL;
if (!MODEL) { console.error('set OV_MODEL'); process.exit(2); }
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const modelRequests = (s) => s.state.requests.filter((u) => /face_landmarker\.task/.test(u)).length;
const until = async (s, fn, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn().catch(() => false)) return true; await s.page.waitForTimeout(250); } return false; };

(async () => {
  const b = await L.chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox', '--no-proxy-server', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const s = await L.openStudio(b, { view: 'desktop', draft: L.baseDraft({ video: null, sourceVideo: null }) });
  await s.ctx.grantPermissions(['camera', 'microphone'], { origin: L.BASE });
  await s.ctx.route(MODEL_URL, (route) => route.fulfill({ status: 200, contentType: 'application/octet-stream', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(MODEL) }));
  await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(600);
  const openFull = async () => { await s.frame.locator('[data-outreach-full-recorder]').first().click(); await s.frame.locator('[data-recorder-overlay]').waitFor({ timeout: 30000 }); await s.frame.getByText('fake_device_0').first().click({ timeout: 30000 }); await s.frame.locator('[data-recorder="camera-effects"]').first().waitFor({ timeout: 30000 }); await s.page.waitForTimeout(1500); };
  const effects = () => s.frame.locator('[data-recorder="camera-effects"] button[title^="Background blur"]').first();
  const badge = () => s.frame.locator('[data-recorder="eye-badge"]').count();

  await openFull();
  check('first open: the badge is not shown and no face model has been requested', (await badge()) === 0 && modelRequests(s) === 0, `${await badge()} / ${modelRequests(s)}`);
  await effects().click(); await s.page.waitForTimeout(300);
  check('first open: the eye switch is off', !(await s.frame.locator('[data-recorder="eye-panel"] input[type="checkbox"]').isChecked()));
  await s.frame.locator('[data-recorder="eye-panel"] input[type="checkbox"]').click({ force: true }); await s.page.waitForTimeout(300);
  check('ticking it asks first (opt-in dialog)', (await s.frame.locator('[data-recorder="eye-optin"]').count()) === 1);
  await s.frame.locator('[data-recorder="eye-optin"] button', { hasText: 'I understand' }).click();
  const live = await until(s, async () => /Small adjustment|tracking|Bypassed|adjust/i.test(await s.frame.locator('[data-recorder="eye-status"]').innerText()), 90000);
  const status1 = await s.frame.locator('[data-recorder="eye-status"]').innerText().catch(() => '');
  check('enabled: the badge shows, the model is requested once and the status is live', live && (await badge()) === 1 && modelRequests(s) === 1, `${status1} | badge ${await badge()} | requests ${modelRequests(s)}`);
  const before = modelRequests(s);

  await s.frame.locator('[data-recorder-overlay] button', { hasText: /^Close$/ }).first().click(); await s.page.waitForTimeout(1000);
  check('closing removes the recorder (no overlay, no badge)', (await s.frame.locator('[data-recorder-overlay]').count()) === 0 && (await badge()) === 0);

  await openFull(); // the same page, no reload
  check('reopened without a reload: the badge is NOT shown', (await badge()) === 0, String(await badge()));
  await effects().click(); await s.page.waitForTimeout(300);
  check('reopened: the eye switch is OFF and no status line is shown', !(await s.frame.locator('[data-recorder="eye-panel"] input[type="checkbox"]').isChecked()) && (await s.frame.locator('[data-recorder="eye-status"]').count()) === 0);
  await s.page.waitForTimeout(6000); // a camera stream has started by now: it must not have asked for the model
  check('reopened: no new face model request while off (the new camera is not corrected)', modelRequests(s) === before, `${modelRequests(s)} vs ${before}`);
  const badgeAfterWait = await badge();
  check('reopened: still no badge after the camera started', badgeAfterWait === 0);

  await s.frame.locator('[data-recorder="eye-panel"] input[type="checkbox"]').click({ force: true }); await s.page.waitForTimeout(300);
  check('a fresh opt-in is asked for again', (await s.frame.locator('[data-recorder="eye-optin"]').count()) === 1 && modelRequests(s) === before);
  await s.frame.locator('[data-recorder="eye-optin"] button', { hasText: 'Cancel' }).click();
  check('cancelling leaves it off', (await badge()) === 0 && modelRequests(s) === before);

  await b.close();
  process.exit(finish() ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
