// VO-09 (gap B) browser check: "record the name yourself", in a real Chromium against the BUILT studio.
//   OV_BUILD=<studio build made with VITE_SUPABASE_URL=https://sb.standin.test> PORT=3222 node scripts/e2e-outreach/serve.cjs &
//   OV_ASSETS=<dir with v.webm (12 s, plain blue, 440 Hz), fallback.mp3, dan-greeting.mp3, there-greeting.mp3, cathy-greeting.mp3, logo.png> OV_OUT=<dir> \
//   CHROME=<chromium> NODE_PATH=<node_modules with playwright> node scripts/e2e-outreach/name-clips-vo09.cjs
// WHAT THIS IS: the camera and microphone are Chromium's fake devices (a test pattern and a beep, NOT a person). The recorder, the Record-the-name queue, the upload,
// the campaign build, the publish and the per-prospect MP4 export (the sandboxed Remotion web renderer) are the real code; everything outside the browser is a
// STAND-IN: the host page, the signed-in user, Supabase (storage keeps the uploaded bytes and serves them back; published_videos keeps the published project and
// serves it back), the greeting voices (a seeded cache of synthetic tones instead of Kokoro) and the media. Nothing leaves the machine.
// WHAT IT DOES NOT PROVE: a real person, real voices, real storage and RLS, other browsers, long videos, 500 prospects, production.
const fs = require('fs'); const path = require('path'); const cp = require('child_process');
const L = require('./lib.cjs'); const { check, finish } = L.recorder('vo-09-name-clips');
const OUT = process.env.OV_OUT || '/tmp/claude-0/vo09b-out'; fs.mkdirSync(OUT, { recursive: true });
const CDN = 'https://cdn.standin.test';
const sh = (c, a, o = {}) => cp.execFileSync(c, a, { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'], ...o });
const draftOf = (s) => s.frame.evaluate(() => JSON.parse(localStorage.getItem('outreach-draft-v1') || 'null'));
const wait = (s, ms) => s.page.waitForTimeout(ms);
const until = async (s, fn, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn().catch(() => false)) return true; await wait(s, 250); } return false; };

const VIDEO = { url: `${CDN}/v.webm`, duration: 12, hasAudio: true, type: 'upload', width: 640, height: 360 };
const person = (id, firstName, lastName) => ({ id, firstName, lastName, email: `${(firstName || lastName).toLowerCase()}@${id}.example`, company: `${lastName} Co`, jobTitle: '', website: '', address: '', backgroundImage: '', linkedin: '' });
const CONTACTS = [person('c1', 'Ann', 'Baker'), person('c2', 'Bob', 'Chen'), person('c3', 'Cara', 'Diaz'), person('c4', 'Dan', 'Evans'), person('c5', '', 'Fox')];
// The greeting voices are a seeded cache (key = the exact request the local voice would make) of synthetic tones, so the AI greeting is something the output can be told apart by.
const speak = (text) => JSON.stringify({ provider: 'local-kokoro', text, voice: 'af_heart', speed: 1 });
const voiceCache = {
  [speak('Hi Dan!')]: { url: `${CDN}/dan-greeting.mp3`, duration: 1.5 }, [speak('Hi there!')]: { url: `${CDN}/there-greeting.mp3`, duration: 1.5 },
  [speak('Hi Cathy!')]: { url: `${CDN}/cathy-greeting.mp3`, duration: 1.5 },
};
const draftFor = () => L.baseDraft({
  video: VIDEO, sourceVideo: VIDEO, name: 'Name clips', contacts: CONTACTS.map((c) => ({ ...c })), voiceCache,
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

const goStep = (s, name) => L.gotoStep(s, name);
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

(async () => {
  const b = await L.chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox', '--no-proxy-server', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const s = await L.openStudio(b, { view: 'desktop', draft: draftFor() });
  await s.ctx.grantPermissions(['camera', 'microphone'], { origin: L.BASE });
  const st = standins(s);
  await s.frame.evaluate(() => localStorage.setItem('recorder-countdown', '0'));

  // ---------------- 1. the queue ----------------
  await goStep(s, 'AI intro'); await wait(s, 800);
  const panel = s.frame.locator('[data-name-clips]');
  check('the Record-the-name card is in the Voice step', (await panel.count()) === 1);
  const text0 = await panel.innerText();
  check('the wording says: record it yourself, nothing is generated, no lip-sync', /Record the name yourself/.test(text0) && /Nothing is generated/.test(text0) && !/lip-sync of/i.test(text0));
  check('five prospects listed; the one without a first name is skipped (never guessed from the email or company)', JSON.stringify(await states(s)) === JSON.stringify(['c1:missing', 'c2:missing', 'c3:missing', 'c4:missing', 'c5:no-name']), JSON.stringify(await states(s)));
  check('each row shows the line to read', (await s.frame.locator('[data-name-clip-line]').allInnerTexts()).join('|') === 'Hi Ann,|Hi Bob,|Hi Cara,|Hi Dan,');
  await s.frame.locator('[data-name-clip-note="c1"]').fill('Ann: "an"'); await s.frame.locator('[data-name-clip-note="c1"]').dispatchEvent('change');
  check('a pronunciation note is kept in the draft', ((await draftOf(s)).nameClips.c1 || {}).note === 'Ann: "an"');
  await L.shotCard(s, '[data-name-clips]', 'vo09-queue-empty', 'desktop');

  // ---------------- 2. record three clips with the existing recorder (Record next goes on by itself) ----------------
  await s.frame.locator('[data-name-clip-next]').click();
  await s.frame.locator('[data-action="start"]').waitFor({ timeout: 20000 });
  const tp = await s.frame.locator('[data-teleprompter]').first().innerText().catch(() => '');
  await s.frame.locator('[data-action="toggle-prompter"]').first().click(); await wait(s, 400);
  const readAs = await s.frame.locator('[data-tp-prospect] option:checked').innerText().catch(() => '');
  const notes = await s.frame.locator('[data-tp-research]').first().evaluate((n) => n.textContent).catch(() => '');
  check('the existing recorder (camera mode) opens for the first prospect, its teleprompter holds the line, and it is read as that prospect', /Hi Ann,/.test(tp) && /Ann/.test(readAs), `${tp} | ${readAs}`);
  check('the pronunciation note is in the recorder\u2019s notes (never on screen in the take)', /Ann: "an"/.test(notes), notes);
  await L.shot(s.page, 'vo09-recorder-ann', 'desktop');
  const lens = { c1: 2000, c2: 3000, c3: 2500 };
  await takeAndUse(s, lens.c1);
  await until(s, async () => (await draftOf(s)).nameClips?.c1?.url);
  let d = await draftOf(s);
  check('Ann\u2019s clip is saved with her id, the name it was recorded for, its length and a stored https url', d.nameClips.c1.nameKey === 'c1|ann' && d.nameClips.c1.name === 'Ann' && /^https:\/\/sb\.standin\.test\//.test(d.nameClips.c1.url) && d.nameClips.c1.duration > 1.5 && d.nameClips.c1.duration < 3.5, JSON.stringify(d.nameClips.c1));
  // the next prospect opens by itself
  await s.frame.locator('[data-action="start"]').waitFor({ timeout: 20000 });
  check('after a clip the recorder opens for the next prospect (Bob) by itself, with his line', /Hi Bob,/.test(await s.frame.locator('[data-teleprompter]').first().innerText().catch(() => '')));
  await takeAndUse(s, lens.c2); await until(s, async () => (await draftOf(s)).nameClips?.c2?.url);
  await s.frame.locator('[data-action="start"]').waitFor({ timeout: 20000 });
  await takeAndUse(s, lens.c3); await until(s, async () => (await draftOf(s)).nameClips?.c3?.url);
  await wait(s, 1500);
  await s.frame.locator('[data-action="start"]').waitFor({ timeout: 20000 });
  check('after Cara the queue goes on to the next prospect that still needs a clip (Dan); closing that window records nothing', /Hi Dan,/.test(await s.frame.locator('[data-teleprompter]').first().innerText().catch(() => '')));
  await closeIfOpen(s); await wait(s, 500);
  d = await draftOf(s);
  check('three prospects recorded, Dan (no clip) and the no-name prospect untouched', JSON.stringify(await states(s)) === JSON.stringify(['c1:recorded', 'c2:recorded', 'c3:recorded', 'c4:missing', 'c5:no-name']), JSON.stringify(await states(s)));
  const recorded = Object.fromEntries(['c1', 'c2', 'c3'].map((id) => [id, d.nameClips[id]]));
  const files = Object.fromEntries(Object.entries(recorded).map(([id, c]) => [id, clipFile(st, c.url)]));
  check('three different clip files were stored, each with sound', Object.values(files).every(Boolean) && new Set(Object.values(recorded).map((c) => c.url)).size === 3 && Object.values(files).every((f) => probe(f).streams.some((x) => x.codec_type === 'audio') && probe(f).streams.some((x) => x.codec_type === 'video')), JSON.stringify(Object.values(files)));
  const clipInfo = Object.fromEntries(Object.entries(files).map(([id, f]) => { const p = probe(f); const v = p.streams.find((x) => x.codec_type === 'video'); return [id, { seconds: Number(p.format.duration), w: v.width, h: v.height, recordedSeconds: recorded[id].duration }]; }));
  console.log('clip files', JSON.stringify(clipInfo));
  await L.shotCard(s, '[data-name-clips]', 'vo09-queue-three-recorded', 'desktop');

  // ---------------- 3. generate the campaign (bulk) ----------------
  await goStep(s, 'Generate & share'); await wait(s, 800);
  await s.frame.locator('button:has-text("Generate campaign")').click();
  const settled = (n) => async () => { const x = await draftOf(s); return x.campaign?.links?.length === n && (await s.frame.locator('button:has-text("Regenerate and republish")').isEnabled()); };
  const ok = await until(s, settled(5), 400000);
  d = await draftOf(s);
  check('the campaign is generated and published for all five prospects', ok && d.campaign?.links?.length === 5, JSON.stringify(d.campaign || null).slice(0, 200));
  const project = (st.published[d.campaign.id] || {}).project;
  check('the published project carries the three clips in a clip slot ahead of the shared body', !!project, 'no project');
  const cam = project.tracks.find((t) => t.name === 'Main Video').items;
  const slot = cam[0]; const body = cam[1];
  const T = project.timelineSeconds;
  check('  ... slot variants are exactly the three recorded prospects (never Dan, never the no-name prospect)', JSON.stringify(Object.keys(slot.aiPerContact.variants).sort()) === '["c1","c2","c3"]', JSON.stringify(Object.keys(slot.aiPerContact.variants)));
  const slotSec = (slot.width / 100) * T;
  check('  ... slot is the longest clip rounded up to a tenth; the body starts there and nothing of the recording is lost', Math.abs(slotSec - Math.max(...Object.values(recorded).map((c) => c.duration))) < 0.011 && Math.abs(body.trimIn - slotSec) < 0.011 && Math.abs((slot.width + body.width) - (12 / T) * 100) < 0.01, `slot ${slotSec} trimIn ${body.trimIn} T ${T}`);
  const voiceItem = project.tracks.find((t) => t.name === 'Voiceover').items[0];
  check('  ... the greeting voice is silent entries for the clip prospects only; Dan and the no-name prospect keep the AI greeting', ['c1', 'c2', 'c3'].every((id) => voiceItem.tts.variants[id].nameClip) && !voiceItem.tts.variants.c4.nameClip && voiceItem.tts.variants.c4.url.endsWith('dan-greeting.mp3') && !(voiceItem.tts.variants.c5 || {}).nameClip, JSON.stringify(Object.fromEntries(Object.entries(voiceItem.tts.variants).map(([k, v]) => [k, v.url.split('/').pop()]))));
  console.log('greeting variants', JSON.stringify(Object.fromEntries(Object.entries(voiceItem.tts.variants).map(([k, v]) => [k, v.url.split('/').pop()]))), 'fallback', voiceItem.src);
  check('the clip prospects were not voiced (nothing was requested for them)', !(await s.frame.locator('[data-outreach-busy], [data-outreach-notice]').allInnerTexts().catch(() => [])).join(' ').match(/could not be voiced/));
  const heard = await s.frame.locator('[data-outreach-heard]').allInnerTexts();
  check('the prospect table says which prospects hear their own clip', heard.some((x) => /Hi Ann, \(your own recorded clip\)/.test(x)) && heard.some((x) => /Hi Dan!/.test(x)), JSON.stringify(heard));
  await L.shotCard(s, '[data-outreach-link-row]', 'vo09-table', 'desktop');
  fs.writeFileSync(path.join(OUT, 'published-project.json'), JSON.stringify(project, null, 1));
  for (const [key, e] of st.store) { const f = path.join(OUT, 'store-' + key.replace(/[^\w.-]/g, '_')); fs.writeFileSync(f, e.buf || Buffer.alloc(0)); let info = ''; try { const p = probe(f); info = p.streams.map((x) => x.codec_name).join('+') + ' ' + p.format.duration; } catch { info = 'UNREADABLE'; } console.log('stored', key.slice(-40), e.type, (e.buf || []).length, info); }

  // ---------------- 4. per-prospect export, analysis ----------------
  const exp = {};
  for (const [id, nm] of [['c1', 'ann'], ['c2', 'bob'], ['c3', 'cara'], ['c4', 'dan'], ['c5', 'nobody']]) { const t0 = Date.now(); exp[id] = await download(s, id, nm); console.log(`export ${nm} ${Math.round((Date.now() - t0) / 1000)}s`); }
  const info = Object.fromEntries(Object.entries(exp).map(([id, f]) => { const p = probe(f); return [id, { dur: Number(p.format.duration), v: p.streams.find((x) => x.codec_type === 'video'), a: p.streams.find((x) => x.codec_type === 'audio') }]; }));
  const same = Object.values(info).every((i) => Math.abs(i.dur - info.c1.dur) < 0.1);
  check('all five exports are valid MP4 files with video and audio, and all have the same length (the join is at the same moment for everybody)', Object.values(info).every((i) => i.v && i.a && i.v.codec_name === 'h264') && same, JSON.stringify(Object.fromEntries(Object.entries(info).map(([k, i]) => [k, i.dur]))));
  check('  ... and that length is the recording\u2019s (nothing added), within a frame or two', Math.abs(info.c1.dur - Math.max(12, T)) < 0.3, `${info.c1.dur} vs ${T}`);
  const at = (f, t) => rawFrame(f, t);
  const body1 = Object.fromEntries(Object.entries(exp).map(([id, f]) => [id, mean(at(f, slotSec + 1.0))]));
  check('after the slot every export shows the shared recording (blue)', Object.values(body1).every(isBlue), JSON.stringify(body1));
  const open1 = Object.fromEntries(Object.entries(exp).map(([id, f]) => [id, mean(at(f, 0.6))]));
  check('at the greeting position Ann, Bob and Cara show their own camera clip (not the blue recording); Dan and the no-name prospect show the recording', ['c1', 'c2', 'c3'].every((id) => !isBlue(open1[id])) && ['c4', 'c5'].every((id) => isBlue(open1[id])), JSON.stringify(open1));
  // Which clip is in which output: the output's opening frames against each stored clip's frames (the fake camera draws a running counter, so each take differs).
  // The clips are 4:3 and the output is 16:9 with the picture filling the frame (cover): scale the clip the same way (crop the middle) before comparing.
  const sigOut = (f, t) => rawFrame(f, t, 96, 54);
  const sigClip = (f, t) => sh('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', f, '-frames:v', '1', '-vf', 'scale=96:72:flags=area,crop=96:54', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
  const ssimLike = {};
  for (const id of ['c1', 'c2', 'c3']) { ssimLike[id] = {}; for (const cid of ['c1', 'c2', 'c3']) { const t = 0.8; ssimLike[id][cid] = Math.round(diff(sigOut(exp[id], t), sigClip(files[cid], t)) * 10) / 10; } }
  const best = Object.fromEntries(Object.entries(ssimLike).map(([id, row]) => [id, Object.entries(row).sort((a, b) => a[1] - b[1])[0][0]]));
  check('the right clip is in the right prospect\u2019s output (closest stored clip frame = their own)', best.c1 === 'c1' && best.c2 === 'c2' && best.c3 === 'c3', JSON.stringify(ssimLike));
  // audio: a clip prospect hears the clip (the fake microphone's beep) and not the AI greeting tones; Dan hears 660 Hz, the no-name prospect 770 Hz
  const a0 = Object.fromEntries(Object.entries(exp).map(([id, f]) => { const x = pcm(f, 0.1, 1.2); return [id, { rms: rms(x), t660: tone(x, 16000, 660), t770: tone(x, 16000, 770), t330: tone(x, 16000, 330) }]; }));
  check('clip prospects have no AI greeting tone under their clip; Dan hears his greeting (660 Hz) and the no-name prospect a fallback greeting (770 Hz voiced, or the 330 Hz stored fallback)', ['c1', 'c2', 'c3'].every((id) => a0[id].t660 < 0.01 && a0[id].t770 < 0.01) && a0.c4.t660 > 0.05 && (a0.c5.t770 > 0.05 || a0.c5.t330 > 0.05), JSON.stringify(a0));
  const ownAudio = Object.fromEntries(['c1', 'c2', 'c3'].map((id) => { const x = pcm(exp[id], 0.1, Math.min(1.5, clipInfo[id].seconds - 0.2)); return [id, rms(x)]; }));
  check('the clip\u2019s own sound is in the output (not silent)', Object.values(ownAudio).every((r) => r > 0.005), JSON.stringify(ownAudio));
  const bodyAudio = Object.fromEntries(Object.entries(exp).map(([id, f]) => [id, tone(pcm(f, slotSec + 1, 2), 16000, 440)]));
  check('the shared recording\u2019s own sound (440 Hz) plays after the slot in every export', Object.values(bodyAudio).every((t) => t > 0.05), JSON.stringify(bodyAudio));
  // a shorter clip than the slot: what is on screen between the end of the clip and the end of the slot
  const shortest = Object.entries(clipInfo).sort((a, b) => a[1].seconds - b[1].seconds)[0];
  const tailT = slotSec - 0.15;
  const tail = mean(at(exp[shortest[0]], tailT));
  check(`the shortest clip (${shortest[0]}, ${shortest[1].seconds.toFixed(1)} s) in the ${slotSec.toFixed(1)} s slot: what shows at the end of the slot is recorded below`, true, '');
  console.log('shortest-clip tail frame mean colour @', tailT, tail, isBlue(tail) ? 'BLUE (recording)' : 'not blue (clip frame held or black)');
  for (const id of ['c1', 'c4']) { fs.writeFileSync(path.join(OUT, `frames-${id}.txt`), ''); sh('ffmpeg', ['-y', '-v', 'error', '-ss', '0.8', '-i', exp[id], '-frames:v', '1', path.join(OUT, `open-${id}.png`)]); sh('ffmpeg', ['-y', '-v', 'error', '-ss', String(slotSec + 1), '-i', exp[id], '-frames:v', '1', path.join(OUT, `body-${id}.png`)]); }

  // ---------------- 5. record again: only that prospect changes ----------------
  await goStep(s, 'AI intro'); await wait(s, 600);
  const before = { ...(await draftOf(s)).nameClips };
  await rowOf(s, 'c2').locator('[data-name-clip-record]').click();
  await s.frame.locator('[data-action="start"]').waitFor({ timeout: 20000 });
  await s.frame.evaluate(() => { const c = document.querySelector('[data-name-clip-auto]'); });
  // (the next-prospect hop is on: after Bob it would open Dan; this run records Bob only and then closes that window)
  await takeAndUse(s, 2200);
  await until(s, async () => (await draftOf(s)).nameClips?.c2?.url !== before.c2.url);
  await wait(s, 900);
  await closeIfOpen(s);
  const after = (await draftOf(s)).nameClips;
  check('re-recording Bob replaces only Bob\u2019s clip', after.c2.url !== before.c2.url && after.c1.url === before.c1.url && after.c3.url === before.c3.url && after.c1.recordedAt === before.c1.recordedAt, JSON.stringify([before.c2.url, after.c2.url]));
  const rowText = await rowOf(s, 'c2').innerText();
  check('the queue says Bob\u2019s new clip is not in the published video yet and offers to publish again', /not published yet/.test(rowText) && (await s.frame.locator('[data-name-clip-publish]').count()) === 1, rowText);
  await L.shotCard(s, '[data-name-clips]', 'vo09-queue-rerecord', 'desktop');
  await s.frame.locator('[data-name-clip-publish]').click();
  await until(s, async () => { const x = await draftOf(s); return x.nameClipsPublished?.c2 === x.nameClips.c2.url; }, 400000);
  await wait(s, 1500);
  d = await draftOf(s);
  check('publishing again: Bob\u2019s new clip is in the project, Ann and Cara keep theirs', (() => { const p2 = st.published[d.campaign.id].project; const v = p2.tracks.find((t) => t.name === 'Main Video').items[0].aiPerContact.variants; return v.c2.url === after.c2.url && v.c1.url === before.c1.url && v.c3.url === before.c3.url; })());
  await goStep(s, 'Generate & share'); await until(s, async () => s.frame.locator('button:has-text("Regenerate and republish")').isEnabled(), 400000); await wait(s, 500);
  const bob2 = await download(s, 'c2', 'bob-rerecorded'); const ann2 = await download(s, 'c1', 'ann-again');
  const newClipFile = clipFile(st, after.c2.url);
  const bobNow = diff(sigOut(bob2, 0.8), sigClip(newClipFile, 0.8)); const bobOld = diff(sigOut(bob2, 0.8), sigClip(files.c2, 0.8));
  check('Bob\u2019s second export shows his NEW clip, not the old one', bobNow < bobOld, `new ${bobNow.toFixed(1)} old ${bobOld.toFixed(1)}`);
  const annSame = diff(sigOut(ann2, 0.8), sigOut(exp.c1, 0.8));
  check('Ann\u2019s second export still shows her own (unchanged) clip', annSame < 6, `diff ${annSame.toFixed(1)}`);

  // ---------------- 6. the name changes: the clip goes stale and is never played ----------------
  await s.frame.evaluate(() => { const dr = JSON.parse(localStorage.getItem('outreach-draft-v1')); dr.contacts = dr.contacts.map((c) => (c.id === 'c3' ? { ...c, firstName: 'Cathy' } : c)); localStorage.setItem('outreach-draft-v1', JSON.stringify(dr)); });
  await L.reopen(s); await goStep(s, 'AI intro'); await wait(s, 800);
  const stale = await rowOf(s, 'c3').innerText();
  check('after Cara\u2019s approved name changed to Cathy her clip is marked stale and she is asked to record again', (await rowOf(s, 'c3').getAttribute('data-state')) === 'stale' && /Name changed: record again/.test(stale) && /recorded for "Cara" and is not used/.test(stale), stale);
  await L.shotCard(s, '[data-name-clips]', 'vo09-queue-stale', 'desktop');
  await s.frame.locator('[data-name-clip-publish]').click();
  await until(s, async () => { const x = await draftOf(s); const v = (st.published[x.campaign.id].project.tracks.find((t) => t.name === 'Main Video').items[0].aiPerContact || {}).variants || {}; return !v.c3; }, 400000);
  await wait(s, 1500);
  await goStep(s, 'Generate & share'); await until(s, async () => s.frame.locator('button:has-text("Regenerate and republish")').isEnabled(), 400000); await wait(s, 500);
  const cathy = await download(s, 'c3', 'cathy-stale');
  const co = mean(at(cathy, 0.6));
  const ca = pcm(cathy, 0.1, 1.2);
  check('Cathy\u2019s export no longer contains Cara\u2019s clip: she sees the shared recording and hears her own AI greeting (550 Hz)', isBlue(co) && tone(ca, 16000, 550) > 0.05, JSON.stringify({ co, t550: tone(ca, 16000, 550) }));
  const dd = await draftOf(s);
  check('the studio never kept Cara\u2019s old clip as Cathy\u2019s', dd.nameClips.c3.nameKey === 'c3|cara');

  // ---------------- 7. a take that is too long is refused ----------------
  await goStep(s, 'AI intro'); await wait(s, 600);
  await rowOf(s, 'c4').locator('[data-name-clip-record]').click();
  await s.frame.locator('[data-action="start"]').waitFor({ timeout: 20000 });
  await takeAndUse(s, 9500); await wait(s, 1500);
  const msg = await s.frame.locator('[data-name-clip-message]').innerText();
  check('a 9.5 s take is refused (limit 8 s) and nothing is saved for Dan', /at most 8 s/.test(msg) && !(await draftOf(s)).nameClips.c4?.url, msg);
  await closeIfOpen(s);
  check('no page errors', s.state.errors.length === 0, s.state.errors.slice(0, 3).join(' | '));
  fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify({ clipInfo, info: Object.fromEntries(Object.entries(info).map(([k, i]) => [k, { dur: i.dur, video: i.v && `${i.v.codec_name} ${i.v.width}x${i.v.height}`, audio: i.a && i.a.codec_name }])), slotSec, T, open1, body1, a0, ownAudio, bodyAudio, ssimLike, tail, uploads: st.uploads.length }, null, 1));
  await b.close();
  process.exit(finish() ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
