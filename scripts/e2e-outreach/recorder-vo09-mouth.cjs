// VO-09 gap C browser check: "Greeting vs mouth" in the Checks-tab eye-contact card, in a real Chromium against the BUILT studio.
//   OV_BUILD=<studio build> PORT=3222 node scripts/e2e-outreach/serve.cjs &
//   NODE_PATH=<node_modules with playwright> CHROME=<chromium> OV_MODEL=<face_landmarker.task> OV_ASSETS=<dir with v.webm (a take made from a STILL portrait), fallback.mp3 (a synthetic greeting WAV), logo.png> node scripts/e2e-outreach/recorder-vo09-mouth.cjs
// WHAT THIS IS: the "take" is a 3 s clip of a STILL AI-generated portrait (NOT a real person, so the mouth never moves) and the greeting is a synthetic tone burst
// (NOT a voice). A real face landmark model reads the frames, so the button, the consent, the 2 s scan window, the verdict display, the timeline and the
// release of the model are exercised end to end. WHAT IT DOES NOT PROVE: that jawOpen tracks speech on real faces, any "risky" verdict on a real
// talking mouth, beards, glasses, non-frontal poses, or whether the thresholds are usable. The "risky" display is covered only by unit tests on synthetic series.
const fs = require('fs'); const path = require('path');
const L = require('./lib.cjs'); const { check, finish } = L.recorder('vo-09-mouth-check');
const MODEL = path.resolve(process.env.OV_MODEL || '');
if (!process.env.OV_MODEL) { console.error('set OV_MODEL'); process.exit(2); }
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const modelRequests = (s) => s.state.requests.filter((u) => /face_landmarker\.task/.test(u)).length;
const newBrowser = () => L.chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox', '--no-proxy-server'] });
const open = async (b) => {
  const s = await L.openStudio(b, { view: 'desktop', draft: L.baseDraft() });
  await s.ctx.route(MODEL_URL, (route) => route.fulfill({ status: 200, contentType: 'application/octet-stream', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(MODEL) }));
  await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(600);
  await s.frame.locator('[data-editor-tool="checks"]').click(); await s.page.waitForTimeout(500);
  return s;
};
const until = async (s, fn, ms = 90000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn().catch(() => false)) return true; await s.page.waitForTimeout(250); } return false; };

(async () => {
  // A. consent given (the studio's own confirm box is accepted by the harness)
  const b = await newBrowser(); const s = await open(b);
  const card = s.frame.locator('[data-outreach-eye-check] [data-outreach-mouth-check]');
  check('the "Greeting vs mouth" section is inside the existing eye-contact card (one panel)', (await card.count()) === 1 && (await s.frame.locator('[data-outreach-mouth-check]').count()) === 1);
  const intro = await card.innerText();
  check('the wording says what it checks, that it does not lip-sync or change the video, and nothing is uploaded', /would play over a moving mouth/.test(intro) && /does not lip-sync or change your video/.test(intro) && /Nothing is uploaded/.test(intro), intro);
  check('nothing runs before the button: no face model request, no consent stored', modelRequests(s) === 0 && !(await s.frame.evaluate(() => localStorage.getItem('outreach-vision-consent:face'))));
  check('the button is enabled when a recording and a greeting exist', !(await s.frame.locator('[data-mouth-check-run]').isDisabled()));
  let dialogText = ''; s.page.removeAllListeners('dialog'); s.page.on('dialog', (d) => { dialogText = d.message(); d.accept(); });
  await s.frame.locator('[data-mouth-check-run]').click();
  const done = await until(s, async () => (await s.frame.locator('[data-mouth-timeline]').count()) > 0 || /could not|not downloaded/.test(await s.frame.locator('[data-outreach-mouth-check]').innerText()));
  const text = await s.frame.locator('[data-outreach-mouth-check]').innerText();
  check('the same face-model consent question is asked first, then the scan finishes', done && /Download the face model/.test(dialogText), `${dialogText} | ${text}`);
  check('consent is remembered under the gaze scan\'s key, and the model was fetched exactly once', (await s.frame.evaluate(() => localStorage.getItem('outreach-vision-consent:face'))) === '1' && modelRequests(s) === 1, String(modelRequests(s)));
  check('the verdict is labelled estimated; a still portrait has a still mouth, so "ok" and no options are offered', /Looks fine \(estimated\)/.test(text) && (await s.frame.locator('[data-mouth-advice]').count()) === 0, text);
  const bars = await s.frame.locator('[data-mouth-row] > div').count(); const gbars = await s.frame.locator('[data-greeting-row] > div').count();
  check('only the greeting window was scanned: 2 s at 10 frames a second = 20 bars on each timeline row (not the whole video)', bars === 20 && gbars === 20, `${bars}/${gbars}`);
  check('the paid lip-sync is untouched: no lip-sync switch was changed and nothing was uploaded', !(await s.frame.evaluate(() => /"lipsync":true/.test(localStorage.getItem('outreach-draft-v1') || ''))) && !s.state.uploads, String(s.state.uploads));
  check('no request left the machine except the face model', s.state.blocked.every((u) => !/mouth|face/.test(u)), s.state.blocked.join(','));
  check('there is no overlay or extra video element left in the page', (await s.frame.evaluate(() => document.querySelectorAll('[data-mouth-overlay], canvas[data-mouth]').length)) === 0);
  // release: a second run builds the landmarker again (the first was closed when the scan ended), so the model is requested a second time
  await s.frame.locator('[data-mouth-check-run]').click();
  await until(s, async () => modelRequests(s) === 2 && (await s.frame.locator('[data-mouth-timeline]').count()) > 0, 90000);
  await s.page.waitForTimeout(500);
  check('after the scan the shared face model is released (a second run creates it again: 2 model requests, not a leaked instance)', modelRequests(s) === 2 && /Looks fine/.test(await s.frame.locator('[data-outreach-mouth-check]').innerText()), String(modelRequests(s)));
  await L.shotCard(s, '[data-outreach-eye-check]', 'vo09-mouth-check', 'desktop');
  await b.close();

  // B. consent declined: nothing is fetched or scanned
  const b2 = await newBrowser(); const s2 = await open(b2);
  s2.page.removeAllListeners('dialog'); s2.page.on('dialog', (d) => d.dismiss());
  await s2.frame.locator('[data-mouth-check-run]').click(); await s2.page.waitForTimeout(1500);
  const t2 = await s2.frame.locator('[data-outreach-mouth-check]').innerText();
  check('declining the model download checks nothing and fetches nothing', /face model was not downloaded/.test(t2) && modelRequests(s2) === 0 && !(await s2.frame.evaluate(() => localStorage.getItem('outreach-vision-consent:face'))), t2);
  await b2.close();

  // D. each prospect's OWN greeting (voiced greetings found in draft.voiceCache, same lookup as the campaign): the mouth is scanned ONCE over the longest one.
  //    OV_ASSETS must also hold g1.mp3 and g2.mp3 (copies of fallback.mp3 under other names = different URLs = different greetings, 2 s and 1.5 s).
  const spoken = (t) => JSON.stringify({ provider: 'minimax', text: t, voice: 'Wise_Woman', speed: 1 });
  const b4 = await newBrowser();
  const s4 = await L.openStudio(b4, { view: 'desktop', draft: L.baseDraft({ voiceCache: { [spoken('Hi Ann!')]: { url: 'https://cdn.standin.test/g1.mp3', duration: 2 }, [spoken('Hi Bob!')]: { url: 'https://cdn.standin.test/g2.mp3', duration: 1.5 }, [spoken('Hi Cara!')]: { url: 'https://cdn.standin.test/g1.mp3', duration: 2 } } }) });
  await s4.ctx.route(MODEL_URL, (route) => route.fulfill({ status: 200, contentType: 'application/octet-stream', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(MODEL) }));
  await L.gotoStep(s4, 'Record'); await s4.page.waitForTimeout(600); await s4.frame.locator('[data-editor-tool="checks"]').click(); await s4.page.waitForTimeout(500);
  s4.page.removeAllListeners('dialog'); s4.page.on('dialog', (d) => d.accept());
  await s4.frame.locator('[data-mouth-check-run]').click();
  await until(s4, async () => (await s4.frame.locator('[data-mouth-timeline]').count()) > 0);
  const t4 = await s4.frame.locator('[data-outreach-mouth-check]').innerText();
  check('per-prospect greetings: 3 different greetings (Ann+Cara share one; Bob, and Dev+Eli on the fallback) are compared against ONE scan of the mouth', /Looks fine for all 3 checked greetings \(5 prospects\)/.test(t4) && modelRequests(s4) === 1, `${t4} | model requests ${modelRequests(s4)}`);
  check('the scan window is the longest greeting (2 s = 20 frames), not each greeting', (await s4.frame.locator('[data-mouth-row] > div').count()) === 20);
  // E. Cancel: stop mid-scan; the model is released (a following run asks for the model again) and nothing is scored
  await s4.frame.locator('[data-mouth-check-run]').click();
  await s4.frame.locator('[data-mouth-cancel]').waitFor({ timeout: 15000 });
  const progress = await s4.frame.locator('[data-mouth-progress]').innerText();
  await s4.frame.locator('[data-mouth-cancel]').click();
  await until(s4, async () => /Stopped/.test(await s4.frame.locator('[data-outreach-mouth-check]').innerText()), 20000);
  const t5 = await s4.frame.locator('[data-outreach-mouth-check]').innerText();
  check('Cancel shows progress while it runs, stops the scan, scores nothing and re-enables the button', progress.length > 0 && /Stopped\. Nothing was checked/.test(t5) && (await s4.frame.locator('[data-mouth-timeline]').count()) === 0 && !(await s4.frame.locator('[data-mouth-check-run]').isDisabled()), `${progress} | ${t5}`);
  const before = modelRequests(s4);
  await s4.frame.locator('[data-mouth-check-run]').click();
  await until(s4, async () => (await s4.frame.locator('[data-mouth-timeline]').count()) > 0);
  check('after Cancel the face model had been released (the next run builds it again) and the page works', modelRequests(s4) === before + 1, `${before} -> ${modelRequests(s4)}`);
  await b4.close();

  // C. no greeting yet: the button is off and says why
  const b3 = await newBrowser(); const s3 = await L.openStudio(b3, { view: 'desktop', draft: L.baseDraft({ voice: { mode: 'stock', stockVoice: 'Wise_Woman', fallbackUrl: '', fallbackDuration: 0 } }) });
  await L.gotoStep(s3, 'Record'); await s3.page.waitForTimeout(600); await s3.frame.locator('[data-editor-tool="checks"]').click(); await s3.page.waitForTimeout(500);
  check('without a greeting the button is disabled and asks for the greeting first', (await s3.frame.locator('[data-mouth-check-run]').isDisabled()) && /Make the greeting first/.test(await s3.frame.locator('[data-outreach-mouth-check]').innerText()));
  await b3.close();
  process.exit(finish() ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
