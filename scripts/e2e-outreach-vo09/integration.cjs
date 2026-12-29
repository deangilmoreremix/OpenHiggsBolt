// VO-09 INTEGRATION browser proof: name card + greeting cover (A), "record the name yourself" (B) and the greeting-vs-mouth check (C) in ONE campaign,
// in a real headless Chromium against the BUILT studio, exported with the studio's own export runner and analysed with ffprobe / ffmpeg.
//   OV_BUILD=<studio build made with VITE_SUPABASE_URL=https://sb.standin.test (see make-integration-build.md)> PORT=3231 node scripts/e2e-outreach/serve.cjs &
//   bash scripts/e2e-outreach-vo09/make-integration-media.sh <assets dir>
//   OV_ASSETS=<assets dir> OV_OUT=<dir> OV_MODEL=<face_landmarker.task> CHROME=<chromium> NODE_PATH=<node_modules with playwright> BASE=http://127.0.0.1:3231 node scripts/e2e-outreach-vo09/integration.cjs
// STAND-INS (nothing is a real person, service or voice): the camera and microphone are Chromium's fake devices (a test pattern and a beep); the "presenter" of the shared
// recording is a STILL AI-generated portrait (not a real person) with a small moving marker, so a held still is visible as "nothing moves"; the greetings are seeded tones
// (not a voice); host page, user, Supabase (storage and published_videos kept in memory). The RISKY verdict is INJECTED: the studio build used here swaps mouthScan.js for a
// stub that returns real results unless window.__ovMouthInject is set (frames + a greeting envelope); no real face produced it.
const fs = require('fs'); const path = require('path'); const cp = require('child_process');
const L = require('../e2e-outreach/lib.cjs'); const { check, finish } = L.recorder('vo-09-integration');
const OUT = process.env.OV_OUT || '/tmp/claude-0/vo09i-out'; fs.mkdirSync(OUT, { recursive: true });
const MODEL = path.resolve(process.env.OV_MODEL || ''); if (!process.env.OV_MODEL) { console.error('set OV_MODEL'); process.exit(2); }
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const CDN = 'https://cdn.standin.test';
const sh = (c, a, o = {}) => cp.execFileSync(c, a, { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'], ...o });
const draftOf = (s) => s.frame.evaluate(() => JSON.parse(localStorage.getItem('outreach-draft-v1') || 'null'));
const wait = (s, ms) => s.page.waitForTimeout(ms);
const until = async (s, fn, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn().catch(() => false)) return true; await wait(s, 250); } return false; };

const VIDEO = { url: `${CDN}/v.webm`, duration: 12, hasAudio: true, type: 'upload', width: 640, height: 360 };
const person = (id, firstName, lastName) => ({ id, firstName, lastName, email: `${(firstName || lastName).toLowerCase()}@${id}.example`, company: `${lastName} Co`, jobTitle: '', website: '', address: '', backgroundImage: '', linkedin: '' });
// c1 Ann: records her own name clip. c2 Bob and c4 Dan: ordinary (AI greeting). c3 Cara: records a clip, then is renamed Cathy (stale). c5: no first name.
const CONTACTS = [person('c1', 'Ann', 'Baker'), person('c2', 'Bob', 'Chen'), person('c3', 'Cara', 'Diaz'), person('c4', 'Dan', 'Evans'), person('c5', '', 'Fox')];
const speak = (text) => JSON.stringify({ provider: 'local-kokoro', text, voice: 'af_heart', speed: 1 });
const GREET = { bob: 2.66, dan: 1.54, cathy: 1.54, there: 1.54, fallback: 2.0 }; // the no-name prospect hears the campaign's fallback greeting (2.0 s)
const voiceCache = {
  [speak('Hi Bob!')]: { url: `${CDN}/bob-greeting.mp3`, duration: GREET.bob }, [speak('Hi Dan!')]: { url: `${CDN}/dan-greeting.mp3`, duration: GREET.dan },
  [speak('Hi Cathy!')]: { url: `${CDN}/cathy-greeting.mp3`, duration: GREET.cathy }, [speak('Hi there!')]: { url: `${CDN}/there-greeting.mp3`, duration: GREET.there },
};
const draftFor = () => L.baseDraft({
  video: VIDEO, sourceVideo: VIDEO, name: 'VO-09 integration (synthetic)', contacts: CONTACTS.map((c) => ({ ...c })), voiceCache,
  voice: { mode: 'local', localVoice: 'af_heart', speed: 1, cloneVoiceId: '', stockVoice: 'Wise_Woman', consent: null, fallbackUrl: `${CDN}/fallback.mp3`, fallbackDuration: 2, respell: {} },
  fallbacks: { firstname: 'there', company: 'your company' }, cta: { enabled: false, label: '', url: '', live: false, abTest: false, labelB: '' },
});

// Storage and the published project, kept in memory (STAND-INS for Supabase).
function standins(s) {
  const store = new Map(); const published = {}; const uploads = [];
  s.ctx.route(/sb\.standin\.test\/(storage|rest)\//, async (route) => {
    const req = route.request(); const url = new URL(req.url()); const m = req.method();
    const h = { 'access-control-allow-origin': '*' };
    if (/\/storage\/v1\/object\//.test(url.pathname)) {
      const key = url.pathname.replace(/^.*\/storage\/v1\/object\/(public\/)?/, '');
      if (m === 'POST' || m === 'PUT') {
        let buf = req.postDataBuffer(); let type = (await req.allHeaders())['content-type'] || 'application/octet-stream';
        // supabase-js sends a File as multipart/form-data (the real storage server unpacks it); the stand-in does the same so the bytes served back are the file itself.
        const mp = /multipart\/form-data;\s*boundary=(.+)$/i.exec(type);
        if (mp && buf) {
          // supabase-js puts a cacheControl field first and the file second: take the part that has a filename.
          const sep = Buffer.from(`--${mp[1]}`); let at = buf.indexOf(sep); let picked = null;
          while (at >= 0 && !picked) {
            const hdrEnd = buf.indexOf(Buffer.from('\r\n\r\n'), at); const next = buf.indexOf(Buffer.from(`\r\n--${mp[1]}`), hdrEnd);
            if (hdrEnd < 0 || next < 0) break;
            const head = buf.subarray(at, hdrEnd).toString();
            if (/filename=/.test(head)) { const ct = /content-type:\s*([^\r\n]+)/i.exec(head); picked = { type: ct ? ct[1] : 'application/octet-stream', body: buf.subarray(hdrEnd + 4, next) }; }
            at = buf.indexOf(sep, next + 2);
          }
          if (picked) { type = picked.type; buf = picked.body; }
        }
        store.set(key, { buf, type }); uploads.push({ key, bytes: buf ? buf.length : 0, type }); return route.fulfill({ status: 200, contentType: 'application/json', headers: h, body: JSON.stringify({ Key: key }) }); }
      if (m === 'GET' && store.has(key)) {
        const { buf, type } = store.get(key); const range = /bytes=(\d*)-(\d*)/.exec((await req.allHeaders()).range || '');
        const base = { ...h, 'accept-ranges': 'bytes', 'content-type': type };
        if (range) { const a = Number(range[1] || 0); const z = Math.min(buf.length - 1, range[2] ? Number(range[2]) : buf.length - 1); return route.fulfill({ status: 206, headers: { ...base, 'content-range': `bytes ${a}-${z}/${buf.length}` }, body: buf.subarray(a, z + 1) }); }
        return route.fulfill({ status: 200, headers: base, body: buf });
      }
      return route.fallback();
    }
    if (/\/rest\/v1\/published_videos/.test(url.pathname) && m === 'POST') {
      const row = JSON.parse(req.postData() || '{}'); published[row.id] = row; published.__last = row.id;
      return route.fulfill({ status: 200, contentType: 'application/json', headers: h, body: JSON.stringify({ id: row.id, title: row.title, view_count: 0, updated_at: new Date().toISOString(), slug: null, privacy: 'unlisted', revision: 1 }) });
    }
    if (/\/rest\/v1\/rpc\/get_published_video/.test(url.pathname)) {
      const { p_id } = JSON.parse(req.postData() || '{}'); const row = published[p_id];
      return route.fulfill({ status: 200, contentType: 'application/json', headers: h, body: JSON.stringify(row ? { id: row.id, title: row.title, project: row.project } : null) });
    }
    return route.fallback();
  });
  return { store, published, uploads };
}

// The editor overlay on the Record step can sit over the stepper pills, so the pill's own click handler is invoked directly.
const goStep = async (s, name) => { await s.frame.locator(`button:has(span:text-is("${name}"))`).first().evaluate((el) => el.click()); await s.page.waitForTimeout(400); };
const closeIfOpen = async (s) => { if (await s.frame.locator('.modal-cancel').count()) { await s.frame.locator('.modal-cancel').first().click().catch(() => {}); await s.page.waitForTimeout(500); } };
const rowOf = (s, id) => s.frame.locator(`[data-name-clip-row="${id}"]`);
const states = (s) => s.frame.locator('[data-name-clip-row]').evaluateAll((r) => r.map((x) => `${x.getAttribute('data-name-clip-row')}:${x.getAttribute('data-state')}`));
// Record one take in the open recorder: start, talk for `ms`, stop, use it.
async function takeAndUse(s, ms) {
  await s.frame.locator('[data-action="start"]').click(); await s.frame.locator('[data-action="stop"]').waitFor({ timeout: 20000 });
  await wait(s, ms); await s.frame.locator('[data-action="stop"]').click();
  await s.frame.locator('[data-action="use-recording"]:not([disabled])').waitFor({ timeout: 120000 });
  await s.frame.locator('[data-action="use-recording"]').click();
}
const clipFile = (st, url) => { const key = new URL(url).pathname.replace(/^.*\/storage\/v1\/object\/public\//, ''); const e = st.store.get(key); if (!e) return null; const f = path.join(OUT, `clip-${key.split('/').pop().replace(/[^\w.-]/g, '_')}`); fs.writeFileSync(f, e.buf); return f; };
const probe = (f) => JSON.parse(sh('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', f]).toString());
const rawFrame = (f, t, w = 64, h = 36) => sh('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', f, '-frames:v', '1', '-vf', `scale=${w}:${h}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
const mean = (b) => { let r = 0; let g = 0; let bl = 0; const n = b.length / 3; for (let i = 0; i < b.length; i += 3) { r += b[i]; g += b[i + 1]; bl += b[i + 2]; } return [r / n, g / n, bl / n].map((x) => Math.round(x)); };
const isBlue = (c) => Math.abs(c[0] - 16) < 25 && Math.abs(c[1] - 48) < 30 && Math.abs(c[2] - 192) < 40;
const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
const pcm = (f, ss, t, sr = 16000) => { const b = sh('ffmpeg', ['-v', 'error', '-ss', String(ss), '-t', String(t), '-i', f, '-vn', '-ac', '1', '-ar', String(sr), '-f', 'f32le', '-']); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length - (b.length % 4))); };
const tone = (x, sr, f) => { const w = 2 * Math.PI * f / sr; const c = 2 * Math.cos(w); let s1 = 0; let s2 = 0; for (let i = 0; i < x.length; i++) { const s = x[i] + c * s1 - s2; s2 = s1; s1 = s; } return Math.round((2 * Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - c * s1 * s2)) / (x.length || 1)) * 1000) / 1000; };
const rms = (x) => Math.round(Math.sqrt(x.reduce((a, b) => a + b * b, 0) / (x.length || 1)) * 1000) / 1000;

async function download(s, id, name) {
  const row = s.frame.locator(`[data-outreach-link-row="${id}"]`);
  await row.locator('[data-outreach-more]').click();
  const dl = s.page.waitForEvent('download', { timeout: 600000 });
  await row.locator('[data-outreach-mp4]').click();
  // Surface a failed export at once (the studio shows the reason in its status line) instead of waiting for a download that never comes.
  let failed = '';
  const watch = setInterval(async () => { const t = await s.frame.locator('[data-outreach-busy]').innerText().catch(() => ''); if (/runner|unsupported|could not|failed|error/i.test(t) && !/Making/.test(t)) failed = t; }, 3000);
  const d = await Promise.race([dl, new Promise((_, rej) => { const i = setInterval(() => { if (failed) { clearInterval(i); rej(new Error(`export failed: ${failed}`)); } }, 1000); })]).finally(() => clearInterval(watch));
  const f = path.join(OUT, `${name}.mp4`); await d.saveAs(f); return f;
}


// ---- analysis helpers (ffmpeg) ----
const rawCrop = (f, t, w = 128, h = 72) => rawFrame(f, t, w, h);
const regionDiff = (a, b, w, h, [x0, y0, x1, y1]) => { let s = 0; let n = 0; for (let y = Math.floor(y0 * h); y < Math.ceil(y1 * h); y++) for (let x = Math.floor(x0 * w); x < Math.ceil(x1 * w); x++) for (let c = 0; c < 3; c++) { const i = (y * w + x) * 3 + c; s += Math.abs(a[i] - b[i]); n++; } return s / n; };
const CARD = [0.03, 0.60, 0.43, 0.78]; const CARDBOX = [0.045, 0.645, 0.125, 0.745]; const TOP = [0, 0, 1, 0.4]; const CONTROL = [0.03, 0.30, 0.43, 0.48]; const CAPTION = [0.03, 0.90, 0.30, 0.97];
// Frame-to-frame motion of the top 40% of the picture (the moving marker lives there; the name card and caption do not): [{t, y}]
function motion(f) {
  const log = path.join(OUT, path.basename(f) + '.motion.txt'); try { fs.unlinkSync(log); } catch { /* none */ }
  sh('ffmpeg', ['-y', '-v', 'error', '-i', f, '-vf', `crop=iw:ih*0.4:0:0,tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=${log}`, '-an', '-f', 'null', '-']);
  let t = null; const out = [];
  for (const l of fs.readFileSync(log, 'utf8').split('\n')) { const m = /pts_time:([\d.]+)/.exec(l); if (m) t = Number(m[1]); const y = /YAVG=([\d.]+)/.exec(l); if (y) out.push({ t, y: Number(y[1]) }); }
  return out;
}
const avgIn = (m, lo, hi) => { const v = m.filter((x) => x.t >= lo && x.t < hi).map((x) => x.y); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN; };
/** First time at or after `from` when the picture moves again (frame difference above the threshold) after a still stretch. */
const movesAgainAt = (m, from, thr = 0.25) => { const x = m.find((p) => p.t >= from && p.y > thr); return x ? x.t : null; };

const openChecks = async (s) => { await goStep(s, 'Record'); await s.page.waitForTimeout(800); if (!(await s.frame.locator('[data-outreach-mouth-check]').count())) { await s.frame.locator('[data-editor-tool="checks"]').click(); await s.page.waitForTimeout(600); } await s.frame.locator('[data-mouth-check-run]').waitFor({ timeout: 60000 }); };
(async () => {
  const b = await L.chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox', '--no-proxy-server', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const s = await L.openStudio(b, { view: 'desktop', draft: draftFor() });
  await s.ctx.grantPermissions(['camera', 'microphone'], { origin: L.BASE });
  const st = standins(s);
  let modelRequests = 0;
  await s.ctx.route(MODEL_URL, (route) => { modelRequests += 1; route.fulfill({ status: 200, contentType: 'application/octet-stream', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(MODEL) }); });
  const dialogs = []; s.page.removeAllListeners('dialog'); s.page.on('dialog', (d) => { dialogs.push(d.message().slice(0, 120)); d.accept(); });
  await s.frame.evaluate(() => localStorage.setItem('recorder-countdown', '0'));

  // ---------------- 1. B: record two name clips (Ann, Cara) with the existing recorder ----------------
  await goStep(s, 'AI intro'); await wait(s, 900);
  check('all three Voice-step cards are present: name clips (B), name card + cover (A)', (await s.frame.locator('[data-name-clips]').count()) === 1 && (await s.frame.locator('[data-outreach-greeting-cover]').count()) === 1);
  await s.frame.locator('[data-name-clip-auto]').uncheck();
  for (const id of ['c1', 'c3']) {
    await s.frame.locator(`[data-name-clip-record="${id}"]`).click();
    await s.frame.locator('[data-action="start"]').waitFor({ timeout: 20000 });
    await takeAndUse(s, id === 'c1' ? 2200 : 2600);
    await until(s, async () => (await draftOf(s)).nameClips?.[id]?.url); await wait(s, 600); await closeIfOpen(s);
  }
  let d = await draftOf(s);
  check('Ann and Cara have recorded clips', !!d.nameClips.c1?.url && !!d.nameClips.c3?.url, JSON.stringify(Object.keys(d.nameClips)));
  const clipSec = { c1: d.nameClips.c1.duration, c3: d.nameClips.c3.duration };
  // Cara is renamed Cathy: her clip is stale and never played.
  await s.frame.evaluate(() => { const dr = JSON.parse(localStorage.getItem('outreach-draft-v1')); dr.contacts = dr.contacts.map((c) => (c.id === 'c3' ? { ...c, firstName: 'Cathy' } : c)); localStorage.setItem('outreach-draft-v1', JSON.stringify(dr)); });
  await L.reopen(s); await goStep(s, 'AI intro'); await wait(s, 900);
  const states = await s.frame.locator('[data-name-clip-row]').evaluateAll((r) => r.map((x) => `${x.getAttribute('data-name-clip-row')}:${x.getAttribute('data-state')}`));
  check('queue: Ann recorded, Bob/Dan not recorded, Cara\u2192Cathy stale, the prospect without a first name skipped', JSON.stringify(states) === JSON.stringify(['c1:recorded', 'c2:missing', 'c3:stale', 'c4:missing', 'c5:no-name']), JSON.stringify(states));

  // ---------------- 2. A: name card on, caption on, cover = hold a still ----------------
  await s.frame.locator('[data-greeting-name-card] [role=switch]').click(); await wait(s, 200);
  await s.frame.locator('[data-greeting-disclosure] [role=switch]').click(); await wait(s, 200);
  await s.frame.locator('[data-greeting-cover-mode]').selectOption('freeze'); await wait(s, 400);
  d = await draftOf(s);
  check('draft: name card on, caption on, cover = hold a still', d.greetingCover.nameCard.on && d.greetingCover.disclosure.on && d.greetingCover.mode === 'freeze', JSON.stringify(d.greetingCover));
  await L.shotCard(s, '[data-outreach-greeting-cover]', 'vo09-integration-cover-card', 'desktop');

  // ---------------- 3. one Generate: clips + still + card ----------------
  await goStep(s, 'Generate & share'); await wait(s, 800);
  const dialogsBefore = dialogs.length;
  await s.frame.locator('button:has-text("Generate campaign")').click();
  const ok = await until(s, async () => { const x = await draftOf(s); return x.campaign?.links?.length === 5 && (await s.frame.locator('button:has-text("Regenerate and republish")').isEnabled()); }, 400000);
  d = await draftOf(s);
  check('one Generate published the campaign for all five prospects', ok && d.campaign?.links?.length === 5, JSON.stringify(d.campaign || null).slice(0, 160));
  const project = (st.published[d.campaign.id] || {}).project;
  fs.writeFileSync(path.join(OUT, 'published-project.json'), JSON.stringify(project, null, 1));
  const ids = project.tracks.map((t) => t.id);
  console.log('track order', JSON.stringify(ids));
  check('published track order is the deterministic one: camera (clip slot + body), voiceover, held still, name card', /^track-video-/.test(ids[0]) && /^track-voiceover-/.test(ids[1]) && ids[2] === 'track-greeting-freeze' && ids[3] === 'track-greeting-card' && ids.length === 4, JSON.stringify(ids));
  check('the same Generate made the still (A) and put the clips in the video (B)', !!d.greetingCover.still?.url && !!project.tracks[0].items[0].aiPerContact?.variants?.c1 && Object.keys(project.tracks[0].items[0].aiPerContact.variants).join() === 'c1', JSON.stringify([d.greetingCover.still, Object.keys(project.tracks[0].items[0].aiPerContact?.variants || {})]));
  check('only Ann\u2019s clip plays (Cara\u2019s is stale), and Ann hears a silent greeting entry, not the AI voice', (() => { const v = project.tracks[1].items[0].tts.variants; return v.c1?.nameClip === true && !v.c3?.nameClip && !!v.c2.url && !!v.c3.url; })());
  const cover = project.tracks.find((t) => t.id === 'track-greeting-freeze').items[0]; const card = project.tracks.find((t) => t.id === 'track-greeting-card').items;
  const cardClip = card.find((i) => i.id === 'greeting-name-card'); const capClip = card.find((i) => i.id === 'greeting-disclosure');
  console.log('cover ends', JSON.stringify(cover.endByContact), 'card ends', JSON.stringify(cardClip.endByContact), 'caption ends', JSON.stringify(capClip.endByContact));
  check('project: Ann has NO cover and NO caption (end = start) but a name card as long as her clip; ordinary prospects have cover, card and caption for their own greeting', cover.endByContact.c1 === 0 && capClip.endByContact.c1 === 0 && Math.abs(cardClip.endByContact.c1 - clipSec.c1) < 0.06 && Math.abs(cover.endByContact.c2 - GREET.bob) < 0.06 && Math.abs(cardClip.endByContact.c2 - GREET.bob) < 0.06 && Math.abs(cover.endByContact.c4 - GREET.dan) < 0.06, JSON.stringify([cover.endByContact, cardClip.endByContact, clipSec]));
  const faceAsks = dialogs.filter((m) => /face model/i.test(m)).length;
  check('Generate asked for the face model once (the still scan)', faceAsks === 1, JSON.stringify(dialogs.slice(dialogsBefore)));
  check('consent stored under the one shared key', (await s.frame.evaluate(() => localStorage.getItem('outreach-vision-consent:face'))) === '1');
  d = await draftOf(s);
  const rowsInVideo = await s.frame.evaluate(() => 0);
  check('Ann\u2019s clip is recorded as published (nameClipsPublished)', d.nameClipsPublished?.c1 === d.nameClips.c1.url && !d.nameClipsPublished?.c3, JSON.stringify(d.nameClipsPublished));
  const T = project.timelineSeconds;
  const clipFiles = { c1: clipFile(st, d.nameClips.c1.url), c3: clipFile(st, d.nameClips.c3.url) };
  const stillBytes = (() => { const k = decodeURIComponent(d.greetingCover.still.url.split('/storage/v1/object/public/')[1] || ''); return st.store.get(k) ? st.store.get(k).buf.length : 0; })();
  console.log('still bytes', stillBytes, 'still at', d.greetingCover.still.at, 'timelineSeconds', T);

  // ---------------- 4. export three prospects with the studio's own runner ----------------
  const exp = {};
  for (const [id, nm] of [['c1', 'ann-clip'], ['c2', 'bob-ordinary'], ['c5', 'fox-noname']]) { const t0 = Date.now(); exp[id] = await download(s, id, nm); console.log(`export ${nm} ${Math.round((Date.now() - t0) / 1000)}s`); }
  const info = Object.fromEntries(Object.entries(exp).map(([id, f]) => { const p = probe(f); return [id, { dur: Number(p.format.duration), v: p.streams.find((x) => x.codec_type === 'video'), a: p.streams.find((x) => x.codec_type === 'audio') }]; }));
  console.log('durations', JSON.stringify(Object.fromEntries(Object.entries(info).map(([k, i]) => [k, i.dur]))), 'plan', T);
  check('all three exports are valid MP4 (h264 + audio) and each lasts the planned time (the project\u2019s timeline)', Object.values(info).every((i) => i.v && i.a && i.v.codec_name === 'h264' && Math.abs(i.dur - T) < 0.2), JSON.stringify(Object.fromEntries(Object.entries(info).map(([k, i]) => [k, i.dur]))));
  const M = Object.fromEntries(Object.entries(exp).map(([id, f]) => [id, motion(f)]));
  // Ann: own clip at the start (moving footage, her clip), no held still.
  const annMove = avgIn(M.c1, 0.3, Math.min(1.9, clipSec.c1 - 0.2));
  check('Ann: her own recorded clip plays at the start (the picture moves; no held still)', annMove > 0.25, `motion ${annMove}`);
  const w = 128; const h = 72;
  // Ann's output: her own clip (the fake camera's green test pattern, NOT the portrait recording) until her clip ends, then the shared recording; the name card is a dark box on it; no caption.
  const lum = (buf, reg) => { let s = 0; let n = 0; for (let y = Math.floor(reg[1] * h); y < Math.ceil(reg[3] * h); y++) for (let x = Math.floor(reg[0] * w); x < Math.ceil(reg[2] * w); x++) { const i = (y * w + x) * 3; s += 0.2126 * buf[i] + 0.7152 * buf[i + 1] + 0.0722 * buf[i + 2]; n++; } return s / n; };
  const greenness = (buf) => { let g = 0; let o = 0; for (let i = 0; i < buf.length; i += 3) { g += buf[i + 1]; o += buf[i] + buf[i + 2]; } return g / (o + 1); };
  const slotSec = project.tracks[0].items[0].width / 100 * T;
  const annOut = rawCrop(exp.c1, 0.8, w, h); const annBody = rawCrop(exp.c1, slotSec + 0.7, w, h); const annLate = rawCrop(exp.c1, slotSec - 0.4, w, h);
  console.log('Ann slot', slotSec.toFixed(2), 's; greenness @0.8', greenness(annOut).toFixed(2), '@slot-0.4', greenness(annLate).toFixed(2), '@slot+0.7', greenness(annBody).toFixed(2));
  check('Ann\u2019s output shows her own clip (the fake camera\u2019s green test pattern) until the end of the clip slot, then the shared recording (the portrait)', greenness(annOut) > 3 && greenness(annLate) > 3 && greenness(annBody) < 1.5, JSON.stringify([greenness(annOut), greenness(annLate), greenness(annBody)]));
  const annCard = lum(annOut, CARDBOX); const annCtl = lum(annOut, [0.6, 0.9, 0.9, 0.97]); const annCap = lum(annOut, CAPTION); // control: plain footage at the same height as the caption
  console.log('Ann luminance: card area', annCard.toFixed(1), 'plain-footage control', annCtl.toFixed(1), 'caption area', annCap.toFixed(1));
  check('Ann has the name card (a dark box in the card area) and no "AI-personalized" caption (the caption area is plain footage like the control area)', annCard < annCtl * 0.85 && Math.abs(annCap - annCtl) < annCtl * 0.05, JSON.stringify({ annCard, annCtl, annCap }));
  // Bob: card + frozen window ending at his own greeting; Fox (no first name): no card.
  const bobStillEnd = movesAgainAt(M.c2, 1.0); const foxStillEnd = movesAgainAt(M.c5, 0.8);
  console.log('Bob picture moves again at', bobStillEnd, '(greeting', GREET.bob, '+ 0.25 s fade-out) ; Fox at', foxStillEnd, '(greeting', GREET.fallback, ')');
  check('Bob: the picture is held still from the start and moves again at the end of HIS greeting (about 2.66 s, minus the 0.25 s fade-out)', avgIn(M.c2, 0.25, 2.2) < 0.2 && bobStillEnd != null && bobStillEnd > GREET.bob - 0.45 && bobStillEnd < GREET.bob + 0.2, `still ${avgIn(M.c2, 0.25, 2.2)} moves ${bobStillEnd}`);
  check('Fox (no first name): the held window follows the fallback greeting length (the 2.0 s fallback greeting), shorter than Bob\u2019s', avgIn(M.c5, 0.25, 1.5) < 0.2 && foxStillEnd != null && foxStillEnd > GREET.fallback - 0.45 && foxStillEnd < GREET.fallback + 0.2 && foxStillEnd < bobStillEnd, `still ${avgIn(M.c5, 0.25, 1.5)} moves ${foxStillEnd}`);
  const bobF = rawCrop(exp.c2, 0.9, w, h); const foxF = rawCrop(exp.c5, 0.9, w, h);
  const bobVsFox = { card: regionDiff(bobF, foxF, w, h, CARD), top: regionDiff(bobF, foxF, w, h, TOP), caption: regionDiff(bobF, foxF, w, h, CAPTION) };
  console.log('Bob vs Fox @0.9 s (same held still): card region', bobVsFox.card.toFixed(1), 'top', bobVsFox.top.toFixed(1), 'caption', bobVsFox.caption.toFixed(1));
  check('Bob has the name card, Fox does not (same held still, only the card area differs; both show the caption)', bobVsFox.card > 8 && bobVsFox.top < 2 && bobVsFox.caption < 3, JSON.stringify(bobVsFox));
  const a = Object.fromEntries(Object.entries(exp).map(([id, f]) => { const x = pcm(f, 0.1, 1.2); return [id, { t550: tone(x, 16000, 550), t660: tone(x, 16000, 660), t770: tone(x, 16000, 770), t330: tone(x, 16000, 330), rms: rms(x) }]; }));
  console.log('audio', JSON.stringify(a));
  check('audio: Ann hears no AI greeting (no 550/660/770/330 Hz tone) but has sound (her own clip); Bob hears his greeting (550 Hz); Fox the fallback greeting (330 Hz)', a.c1.t550 < 0.01 && a.c1.t660 < 0.01 && a.c1.t770 < 0.01 && a.c1.t330 < 0.01 && a.c1.rms > 0.005 && a.c2.t550 > 0.05 && a.c5.t330 > 0.05, JSON.stringify(a));
  for (const [id, f] of Object.entries(exp)) for (const t of [0.8, 4]) sh('ffmpeg', ['-y', '-v', 'error', '-ss', String(t), '-i', f, '-frames:v', '1', path.join(OUT, `frame-${id}-${t}.png`)]);

  // ---------------- 5. C: the mouth check (real face model on the still portrait; fake camera is not used by the check) ----------------
  await goStep(s, 'Record'); await wait(s, 800);
  await s.frame.locator('[data-editor-tool="checks"]').click(); await wait(s, 600);
  const mouth = s.frame.locator('[data-outreach-mouth-check]');
  check('Greeting vs mouth is in the Checks tab', (await mouth.count()) === 1);
  const asksBefore = dialogs.filter((m) => /face model/i.test(m)).length;
  await s.frame.locator('[data-mouth-check-run]').click();
  const done = await until(s, async () => /Looks fine|May look out|Not sure|could not|not checked/i.test(await mouth.innerText()) && (await s.frame.locator('[data-mouth-check-run]').innerText()) !== 'Checking\u2026', 120000);
  const txt = await mouth.innerText();
  console.log('mouth check text:', txt.replace(/\s+/g, ' ').slice(0, 700));
  check('the mouth check finished and says "Looks fine (estimated)" (a still portrait: the mouth does not move)', done && /Looks fine \(estimated\)/.test(txt), txt.slice(0, 300));
  check('no second face-model question: the consent from Generate is reused (one shared key)', dialogs.filter((m) => /face model/i.test(m)).length === asksBefore, JSON.stringify(dialogs));
  const summary = await s.frame.locator('[data-mouth-summary]').innerText().catch(() => '');
  check('Ann (own clip) is counted as NOT checked: the summary says so and she is in no ok/risky count', /1 more prospect was not checked \(their own recorded name clip plays\)/.test(summary) && /Looks fine for all/.test(summary), summary);
  const note = (await s.frame.locator('[data-mouth-note]').allInnerTexts()).join(' | ');
  check('the note says a name clip plays for her, so she hears your own voice, and she is not counted as fine or risky', /1 prospect was not checked: a name clip you recorded plays for them/.test(note) && /Not counted as fine or risky/.test(note), note);
  await L.shotCard(s, '[data-outreach-mouth-check]', 'vo09-integration-mouth-ok', 'desktop');

  // ---------------- 6. RISKY verdict, INJECTED, and the three advice buttons ----------------
  // First put the settings the buttons will change into a known "off" state (through the real controls).
  await goStep(s, 'AI intro'); await wait(s, 600);
  await s.frame.locator('[data-greeting-name-card] [role=switch]').click(); await wait(s, 200);
  await s.frame.locator('[data-greeting-cover-mode]').selectOption('none'); await wait(s, 300);
  const off = (await draftOf(s)).greetingCover;
  check('(setup) name card off and cover none, ready for the advice buttons', !off.nameCard.on && off.mode === 'none', JSON.stringify(off));
  await openChecks(s);
  const mk = (f) => Array.from({ length: 30 }, (_, i) => { const t = (i + 0.5) / 10; return { t, mouth: f(t) }; });
  const injected = { frames: mk((t) => ({ jawOpen: 0.02 + 0.16 * (Math.floor(t * 5.3) % 2 === 0 ? 1 : 0.1), mouthClose: 0, mouthFunnel: 0, mouthPucker: 0 })), env: Array.from({ length: 150 }, (_, i) => (Math.floor(i * 0.02 * 8) % 2 === 0 ? 0.9 : 0.05)), hopSec: 0.02, duration: 3 };
  await s.frame.evaluate((inj) => { window.__ovMouthInject = inj; }, injected);
  await s.frame.locator('[data-mouth-check-run]').click();
  const risky = await until(s, async () => /May look out of sync/.test(await mouth.innerText()), 60000);
  const rtxt = await mouth.innerText();
  console.log('RISKY (INJECTED) text:', rtxt.replace(/\s+/g, ' ').slice(0, 800));
  check('RISKY verdict shown (INJECTED scan result: synthetic frames + envelope, not a real face): "May look out of sync (estimated)"', risky && (await s.frame.evaluate(() => window.__ovMouthInjectUsed)) >= 1, rtxt.slice(0, 200));
  const opts = await s.frame.locator('[data-mouth-option]').evaluateAll((n) => n.map((x) => ({ id: x.getAttribute('data-mouth-option'), button: !!x.querySelector('button') })));
  console.log('advice options', JSON.stringify(opts));
  check('three actionable options have an Open button; the paid lip-sync is text only, with no button', JSON.stringify(opts) === JSON.stringify([{ id: 'name-card', button: true }, { id: 'cover', button: true }, { id: 'rerecord-name', button: true }, { id: 'paid-lipsync', button: false }]), JSON.stringify(opts));
  const affected = await s.frame.locator('[data-mouth-affected]').innerText().catch(() => '');
  check('Ann is not among the affected prospects (not checked)', !/Ann/.test(affected) && /Bob|Cathy|Dan/.test(affected), affected);
  await L.shotCard(s, '[data-outreach-mouth-check]', 'vo09-integration-mouth-risky-injected', 'desktop');
  const stepNow = () => s.frame.evaluate(() => { const a = [...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-current') === 'step'); return a ? a.innerText.replace(/\s+/g, ' ').trim() : ''; });
  const openOpt = (id) => s.frame.locator(`[data-mouth-option="${id}"] button`).click();
  const backToChecks = async () => { await openChecks(s); };
  const focused = () => s.frame.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName}${a.getAttribute('role') ? '[' + a.getAttribute('role') + ']' : ''}|${a.closest('[data-greeting-name-card]') ? 'name-card' : a.hasAttribute('data-greeting-cover-mode') ? 'cover-mode' : a.hasAttribute('data-name-clip-next') ? 'clip-next' : ''}` : ''; });
  // name-card
  await openOpt('name-card'); await wait(s, 700);
  const sw = await s.frame.locator('[data-greeting-name-card] [role=switch]').getAttribute('aria-checked');
  d = await draftOf(s);
  check('name-card button: moves to the AI intro step, turns the name card ON and focuses its switch', (await s.frame.locator('[data-outreach-greeting-cover]').count()) === 1 && d.greetingCover.nameCard.on === true && sw === 'true' && /name-card/.test(await focused()), JSON.stringify([d.greetingCover.nameCard, sw, await focused()]));
  await L.shotCard(s, '[data-outreach-greeting-cover]', 'vo09-integration-advice-name-card', 'desktop');
  // cover
  await backToChecks(); await openOpt('cover'); await wait(s, 700);
  d = await draftOf(s);
  check('cover button: moves to the AI intro step, sets "hold a still" and focuses the cover choice', d.greetingCover.mode === 'freeze' && (await s.frame.locator('[data-greeting-cover-mode]').inputValue()) === 'freeze' && /cover-mode/.test(await focused()), JSON.stringify([d.greetingCover.mode, await focused()]));
  // rerecord-name
  await backToChecks(); await openOpt('rerecord-name'); await wait(s, 700);
  const hi = await s.frame.locator('[data-name-clip-affected]').evaluateAll((n) => n.map((x) => x.getAttribute('data-name-clip-row')));
  check('rerecord-name button: moves to the AI intro step, focuses the "Record the name yourself" card and marks the affected prospects (Bob, Cathy, Dan, the no-name one; not Ann)', (await s.frame.locator('[data-name-clips]').count()) === 1 && /clip-next/.test(await focused()) && JSON.stringify(hi) === JSON.stringify(['c2', 'c3', 'c4', 'c5']), JSON.stringify([hi, await focused()]));
  await L.shotCard(s, '[data-name-clips]', 'vo09-integration-advice-rerecord', 'desktop');
  check('the paid lip-sync was never switched on by any of this', !(await draftOf(s)).voice.lipsync);
  check('no page errors', s.state.errors.length === 0, s.state.errors.slice(0, 3).join(' | '));
  console.log('face model downloads (route hits):', modelRequests, 'dialogs about the face model:', dialogs.filter((m) => /face model/i.test(m)).length);
  fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify({ info: Object.fromEntries(Object.entries(info).map(([k, i]) => [k, { dur: i.dur }])), plan: T, clipSec, bobStillEnd, foxStillEnd, bobVsFox, annLuminance: { annCard, annCtl, annCap }, slotSec, modelRequests, dialogs }, null, 1));
  await b.close();
  process.exit(finish() ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
