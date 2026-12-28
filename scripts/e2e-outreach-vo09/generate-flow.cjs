// VO-09 follow-up: the REAL Generate flow of the built studio in real headless Chromium, for the greeting cover settings.
// Drives the UI (AI intro step (the Voice section) -> choose the cover -> Generate), then writes what the studio published and uploaded to $VO09_OUT.
// STAND-INS (nothing is a person or a real service): host page, signed-in user, Supabase (storage kept in memory, rest answered canned), the
// speech service (/api/agent-audio answers a pure tone file of a different length per name), the "presenter" (a moving test pattern: 3 s silence
// then a 220 Hz tone, so the first words start at 3 s), the MuAPI key (a fake string). The face model file is the upstream file served locally.
//   BASE=http://127.0.0.1:3244 VO09_OUT=<dir> OV_ASSETS=<assets dir> MODE=freeze|cutaway [FACE_MODEL=<face_landmarker.task>] [CONSENT=1] node generate-flow.cjs
const fs = require('fs'); const path = require('path');
const L = require('../e2e-outreach/lib.cjs'); const W = require('../e2e-outreach-vo06/workflow-lib.cjs');
const OUT = process.env.VO09_OUT; const MODE = process.env.MODE || 'freeze'
const FACE_MODEL = process.env.FACE_MODEL || ''; const PRECONSENT = process.env.CONSENT === '1';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FV = { url: 'https://cdn.standin.test/v.webm', duration: 8, hasAudio: true, type: 'upload', width: 640, height: 360 };
const CONTACTS = [
  { id: 'ann', firstName: 'Annabelle', lastName: 'Stone', email: 'annabelle@acme.example', company: 'Acme Plumbing', jobTitle: '', website: '', address: '', backgroundImage: '', linkedin: '' },
  { id: 'bo', firstName: 'Bo', lastName: 'Lee', email: 'bo@fox.example', company: 'Fox Studio', jobTitle: '', website: '', address: '', backgroundImage: '', linkedin: '' },
  { id: 'nn', firstName: '', lastName: '', email: 'info@noname.example', company: '', jobTitle: '', website: '', address: '', backgroundImage: '', linkedin: '' },
];
(async () => {
  const b = await L.chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--no-proxy-server', '--autoplay-policy=no-user-gesture-required'] });
  const research = { ann: { overrides: { logo: 'https://cdn.standin.test/logo.png' } } }; // the approved logo of Annabelle only
  const draft = L.baseDraft({ video: FV, sourceVideo: FV, contacts: CONTACTS, research, greeting: 'Hi {{firstname}}!', name: 'VO-09 generate flow (synthetic)' });
  const s = await L.openStudio(b, { draft });
  const net = W.installNet(s.ctx, { coreDir: '/nonexistent' });
  const log = { dialogs: [], tts: [], upserts: [], requests: [], faceModelRequested: false };
  // DECLINE_FACE=1: the person answers "Cancel" to the face-model question (every other question is accepted, as lib.cjs does).
  if (process.env.DECLINE_FACE === '1') { s.page.removeAllListeners('dialog'); s.page.on('dialog', (d) => { log.dialogs.push(d.message().slice(0, 160)); return /face model/i.test(d.message()) ? d.dismiss() : d.accept(); }); }
  else s.page.on('dialog', (d) => log.dialogs.push(d.message().slice(0, 160)));
  await s.page.evaluate(({ consent }) => { localStorage.setItem('muapi_key', btoa('muapi_2024_standin-key-0123456789')); if (consent) localStorage.setItem('outreach-vision-consent:face', '1'); }, { consent: PRECONSENT }); // STAND-IN key (a fake string)
  // STAND-IN speech service: a tone file per name (3.6 s, 1.4 s, 1.2 s).
  await s.ctx.route('**/api/agent-audio', async (route) => {
    const body = JSON.parse(route.request().postData() || '{}'); log.tts.push(body.text || body.action);
    const f = /Annabelle/.test(body.text || '') ? 'greet-annabelle.wav' : /Bo\b/.test(body.text || '') ? 'greet-bo.wav' : 'greet-there.wav';
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, status: 'done', url: `https://cdn.standin.test/${f}` }) });
  });
  // STAND-IN published_videos table: keeps the project that was published.
  await s.ctx.route(/^https:\/\/sb\.standin\.test\/rest\/v1\/published_videos/, async (route) => {
    const req = route.request(); const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (req.method() === 'POST' || req.method() === 'PATCH') { const row = JSON.parse(req.postData() || '{}'); log.upserts.push(row); return route.fulfill({ status: 201, contentType: 'application/json', headers: cors, body: JSON.stringify({ id: row.id, title: row.title, view_count: 0, updated_at: new Date().toISOString(), slug: null, privacy: 'unlisted', revision: 1 }) }); }
    return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '[]' });
  });
  if (FACE_MODEL) await s.ctx.route('**/face_landmarker.task', (route) => { log.faceModelRequested = true; route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/octet-stream' }, body: fs.readFileSync(FACE_MODEL) }); });
  s.page.on('request', (r) => { if (/face_landmarker|storage\.googleapis/.test(r.url())) log.faceModelRequested = true; });
  const notFound = []; s.page.on('response', (r) => { if (r.status() === 404) notFound.push(new URL(r.url()).host + new URL(r.url()).pathname); });
  const F = s.frame;
  const text = () => F.evaluate(() => document.body.innerText);
  const note = (k, v) => console.log('FACT', k, '=', typeof v === 'string' ? v : JSON.stringify(v));
  // Step: Voice. Choose the cover and the name card through the real controls.
  await L.gotoStep(s, 'AI intro'); await s.page.waitForTimeout(600);
  const panel = F.locator('[data-outreach-greeting-cover]');
  note('panel present', await panel.count());
  await F.locator('[data-greeting-name-card] [role=switch]').click(); await s.page.waitForTimeout(200);
  await F.locator('[data-greeting-cover-mode]').selectOption(MODE); await s.page.waitForTimeout(300);
  if (MODE === 'cutaway') { await F.locator('[data-greeting-cover-asset]').selectOption('logo'); await s.page.waitForTimeout(200); }
  note('problem shown before Generate', (await F.locator('[data-greeting-cover-problem]').allInnerTexts()).join(' | '));
  await s.page.screenshot({ path: path.join(OUT, `voice-${MODE}.png`) });
  // Step: Generate.
  await L.gotoStep(s, 'Generate & share'); await s.page.waitForTimeout(500);
  const gen = F.locator('button:has-text("Generate campaign")').first();
  note('generate button enabled', await gen.isEnabled());
  const t0 = Date.now();
  await gen.click();
  let msg = '';
  for (let i = 0; i < Number(process.env.WAIT_S || 240); i += 1) { await sleep(1000); const t = await text(); const m = /(Campaign published[^\n]*|Something went wrong[^\n]*|could not[^\n]*|Stopped[^\n]*)/i.exec(t); if (m) { msg = m[1]; break; } }
  if (!msg) note('page text at timeout', (await text()).replace(/\s+/g, ' ').slice(0, 1500));
  note('console errors', s.state.consoleErrors.slice(0, 6));
  note('seconds', Math.round((Date.now() - t0) / 1000)); note('studio message', msg.slice(0, 400));
  await s.page.waitForTimeout(1500);
  await s.page.screenshot({ path: path.join(OUT, `generate-${MODE}.png`) });
  const d = await s.page.evaluate(() => JSON.parse(document.getElementById('studio').contentWindow.localStorage.getItem('outreach-draft-v1') || 'null'));
  note('draft.greetingCover', d.greetingCover); note('campaign links', (d.campaign?.links || []).map((l) => ({ id: l.contactId, link: l.link })));
  note('face-model consent stored', await s.page.evaluate(() => document.getElementById('studio').contentWindow.localStorage.getItem('outreach-vision-consent:face')));
  note('dialogs', log.dialogs); note('tts texts', log.tts); note('face model requested', log.faceModelRequested);
  note('uploads', net.uploads.map((u) => `${u.key.split('/').slice(-1)[0]} ${u.bytes}B ${u.type}`));
  note('404 responses', [...new Set(notFound)]);
  note('page errors', s.state.errors); note('blocked hosts', [...new Set(s.state.blocked)].slice(0, 12));
  const project = log.upserts.length ? log.upserts[log.upserts.length - 1].project : null;
  fs.writeFileSync(path.join(OUT, `${MODE}-project.json`), JSON.stringify({ project, links: d.campaign?.links || [], cover: d.greetingCover }, null, 1));
  // keep the stored files the project points at (the still, the greetings) so the export can read them
  const still = d.greetingCover?.still?.url; if (still) { const key = decodeURIComponent(still.split('/storage/v1/object/public/')[1] || ''); const hit = net.store.get(key); if (hit) fs.writeFileSync(path.join(OUT, `${MODE}-still.jpg`), hit.body); note('still bytes', hit ? hit.body.length : 'not in store'); }
  // keep every stored file (the still, the greetings) so export-flow.cjs can serve them back under the same addresses
  const dir = path.join(OUT, `${MODE}-store`); fs.mkdirSync(dir, { recursive: true }); const idx = {};
  for (const [key, v] of net.store) { const f = Buffer.from(key).toString('base64url').slice(0, 120); fs.writeFileSync(path.join(dir, f), v.body); idx[key] = { file: f, type: v.type }; }
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(idx));
  note('tracks', project ? project.tracks.map((t) => t.id) : null);
  await s.ctx.close(); await b.close(); net.close();
  process.exit(0);
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
