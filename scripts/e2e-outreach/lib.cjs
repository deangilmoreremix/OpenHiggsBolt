// Shared helpers for the Video Outreach browser checks (scripts/e2e-outreach/*.cjs).
// EVERYTHING EXTERNAL IS A STAND-IN: the host page (harness.html), the signed-in user, saved profiles, the research service,
// the Supabase rpc calls and the media. Nothing leaves the machine: every request that is not 127.0.0.1 is answered here or aborted.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:3222';
const ROOT = path.resolve(__dirname, '../..');
const SHOTS = process.env.OV_SHOTS || path.join(ROOT, 'docs/outreach/screenshots'); const RESULTS = process.env.OV_RESULTS || path.join(ROOT, 'docs/outreach/browser-results');
fs.mkdirSync(SHOTS, { recursive: true }); fs.mkdirSync(RESULTS, { recursive: true });

const VIEWS = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };

// Five stand-in prospects. Ann and Bob share a domain (a duplicate business); Cara's site has a saved profile on the host;
// Eli has no website.
const PROSPECTS = [
  { id: 'cann', firstName: 'Ann', lastName: 'Baker', email: 'ann@acme-plumbing.example', company: 'Acme Plumbing', jobTitle: 'Owner', website: 'https://acme-plumbing.example/' },
  { id: 'cbob', firstName: 'Bob', lastName: 'Chen', email: 'bob@acme-plumbing.example', company: 'Acme Plumbing', jobTitle: 'Manager', website: 'https://www.acme-plumbing.example/about' },
  { id: 'ccara', firstName: 'Cara', lastName: 'Diaz', email: 'cara@saved-bakery.example', company: 'Saved Bakery', jobTitle: 'Baker', website: 'https://saved-bakery.example/' },
  { id: 'cdev', firstName: 'Dev', lastName: 'Evans', email: 'dev@evergreen-dental.example', company: 'Evergreen Dental', jobTitle: 'Dentist', website: 'https://evergreen-dental.example/' },
  { id: 'celi', firstName: 'Eli', lastName: 'Fox', email: 'eli@fox-studio.example', company: 'Fox Studio', jobTitle: 'Designer', website: '' },
].map((c) => ({ address: '', backgroundImage: '', linkedin: '', ...c }));

// An https address like a real uploaded video; the route below answers it from assets/v.webm (with Range support so <video> can seek).
const CDN = 'https://cdn.standin.test';
const VIDEO = { url: `${CDN}/v.webm`, duration: 3, hasAudio: true, type: 'upload', width: 640, height: 360 };

function baseDraft(extra = {}) {
  return {
    version: 1, video: VIDEO, sourceVideo: VIDEO,
    voice: { mode: 'stock', cloneVoiceId: '', stockVoice: 'Wise_Woman', consent: null, fallbackUrl: `${CDN}/fallback.mp3`, fallbackDuration: 2 },
    greeting: 'Hi {{firstname}}!', header: 'Hi {{firstname}}, I made this for you', message: 'Excited to show how we can help {{company}}.',
    fallbacks: { firstname: 'there', company: 'your company' },
    cta: { enabled: true, label: 'Schedule a demo', url: 'https://cal.com/standin/demo', live: false, abTest: false, labelB: '' },
    contacts: PROSPECTS.map((c) => ({ ...c })), name: 'Stand-in outreach', ...extra,
  };
}

/** A generated campaign (stand-in ids and links) so the Generate step shows the prospect table, follow-up, engagement and bulk cards. */
function campaignFor(contacts) {
  return {
    id: 'standin-campaign-1', url: 'https://host.standin.test/watch/standin-campaign-1', publishedAt: '2026-12-10T10:00:00.000Z',
    links: contacts.map((c) => ({ contactId: c.id, name: [c.firstName, c.lastName].filter(Boolean).join(' '), email: c.email, company: c.company, voiced: true, link: `https://host.standin.test/watch/standin-campaign-1?c=${c.id}&firstName=${encodeURIComponent(c.firstName)}` })),
  };
}


// STAND-IN research service answer (shape follows tests/outreach/research/fixtures.ts BEAM_CONTRACT; not real worker output).
const T = '2026-12-01T10:00:00.000Z';
function researchBody(website) {
  const host = new URL(website).hostname.replace(/^www\./, '');
  const o = `https://${host}`;
  return {
    jobId: 'standin-job-' + host, status: 'complete', cached: true, providerAttempts: ['scrapling_beam'], pagesCrawled: 7,
    result: {
      job_id: 'standin-job', status: 'complete', depth: 'deep', provider_used: 'scrapling_beam', pages_crawled: 7,
      discovered_assets: [
        { id: 'disc_1', source_url: `${o}/img/logo.png`, preview_url: `${o}/img/logo.png`, category: 'logo', quality_score: 0.9, source_page: `${o}/`, extraction_method: 'scrapling_static', extracted_at: T },
        { id: 'disc_2', source_url: `${o}/img/van.jpg`, preview_url: `${o}/img/van.jpg`, category: 'branded_vehicle', extraction_method: 'scrapling_static', extracted_at: T },
      ],
      business_profile: {
        name: host.split('.')[0].replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()) + ' (stand-in)', website: `${o}/`, address: '12 Main St, Tampa FL',
        phone: { value: '+1 813 555 0100', source_url: `${o}/contact`, method: 'tel', confidence: 0.9 },
        email: { value: `hello@${host}`, source_url: `${o}/contact`, method: 'mailto', confidence: 0.9 },
        social_profiles: { facebook: 'https://www.facebook.com/standin' },
        products: [{ name: 'Water heater', description: 'Tankless units', price: '$1,200', image_url: `${o}/img/heater.jpg`, source_url: `${o}/products/heater`, confidence: 0.8 }],
        services: [{ name: 'Drain cleaning', source_url: `${o}/services/drains`, confidence: 0.8 }],
        testimonials: [{ text: 'Fast and tidy.', author: 'J. Smith', source_url: `${o}/reviews`, confidence: 0.7 }],
        brand: { primary_color: '#0a5cff', accent_color: 'red', palette: ['#0A5CFF', '#ffffff'], typography: 'Inter', logo_variants: [`${o}/img/logo-dark.png`], slogan: 'Fixed right, first time', headline: 'Fast local help', offers: ['10% off drain cleaning'], source_url: `${o}/`, confidence: 0.75 },
        locations: [{ name: 'Tampa', address: '12 Main St, Tampa FL', source_url: `${o}/locations` }],
        videos: [`${o}/media/intro.mp4`], extraction_method: 'scrapling_static', extracted_at: T,
      },
    },
  };
}
const researchStandin = async (route) => {
  const req = route.request();
  if (req.method() === 'POST') { const { websiteUrl } = JSON.parse(req.postData() || '{}'); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(researchBody(websiteUrl)) }); }
  return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
};

const iso = (daysAgo) => new Date(Date.now() - daysAgo * 864e5).toISOString();
// STAND-IN recorded activity, in the shape of the video_events_by_contact_v2 rpc rows.
const RPC_ROWS = [
  { contact_id: 'cann', views: 3, plays: 2, completes: 1, cta_clicks: 1, leads: 0, max_progress: 100, watch_seconds: 40, last_seen: iso(1) },
  { contact_id: 'cbob', views: 1, plays: 0, completes: 0, cta_clicks: 0, leads: 0, max_progress: 0, watch_seconds: 0, last_seen: iso(2) },
  { contact_id: 'cdev', views: 2, plays: 1, completes: 0, cta_clicks: 0, leads: 1, max_progress: 60, watch_seconds: 20, last_seen: iso(3) },
];
const manyContacts = (n) => Array.from({ length: n }, (_, i) => ({ id: 'cm' + i, firstName: 'Pat' + i, lastName: 'Many', email: `pat${i}@many${i}.example`, company: 'Many Co ' + i, jobTitle: '', website: `https://many${i}.example/`, address: '', backgroundImage: '', linkedin: '' }));

const onboardingDone = { step: 6, completedAt: '2026-12-01T10:00:00.000Z', firstVideo: 'later' };

async function openStudio(browser, { view = 'desktop', draft = baseDraft(), saved = null, fresh = true, rpcRows = [], storageFail = false, research = null, events = null, hostFail = '' } = {}) {
  const ctx = await browser.newContext({ viewport: VIEWS[view], acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'], deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const state = { blocked: [], researchCalls: [], rpc: [], errors: [], consoleErrors: [], clipboard: [], requests: [] };
  page.on('pageerror', (e) => state.errors.push(String(e && e.message || e)));
  // Only host + path are kept (query strings can carry tokens) and the list is capped, so a long run cannot grow it without bound.
  const redact = (u) => { try { const x = new URL(u); return x.protocol === 'data:' ? 'data:' : `${x.origin === 'null' ? x.protocol : x.origin}${x.pathname}`; } catch { return String(u).split(/[?#]/)[0]; } };
  page.on('request', (r) => { if (state.requests.length < 5000) state.requests.push(redact(r.url())); }); // every request of the page, its frames and workers (the workflow spec checks what was downloaded)
  page.on('console', (m) => { if (m.type() === 'error') state.consoleErrors.push(m.text()); });
  page.on('dialog', (d) => { state.lastDialog = d.message(); d.accept(d.defaultValue() || 'stand-in reason'); });
  await ctx.addInitScript(({ draft, flag, done }) => {
    try {
      if (!sessionStorage.getItem(flag)) {
        sessionStorage.setItem(flag, '1');
        if (draft) localStorage.setItem('outreach-draft-v1', JSON.stringify(draft));
        localStorage.setItem('smartvideo-outreach-onboarding-v1:user_standin', JSON.stringify(done));
      }
    } catch (e) { /* about:blank */ }
  }, { draft: fresh ? draft : null, flag: 'ov-seeded', done: onboardingDone });
  // Network: serve the stand-in assets and the studio locally, answer the service calls with stand-ins, abort everything else.
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === 'cdn.standin.test') {
      const name = url.pathname.slice(1); const dir = process.env.OV_ASSETS || path.join(__dirname, 'assets');
      const file = path.join(dir, name);
      const body = fs.existsSync(file) ? fs.readFileSync(file) : Buffer.alloc(64);
      const type = name.endsWith('.webm') ? 'video/webm' : name.endsWith('.png') ? 'image/png' : 'audio/mpeg';
      const range = /bytes=(\d*)-(\d*)/.exec(route.request().headers().range || '');
      const base = { 'access-control-allow-origin': '*', 'accept-ranges': 'bytes', 'content-type': type };
      if (range) { const a = Number(range[1] || 0); const z = Math.min(body.length - 1, range[2] ? Number(range[2]) : body.length - 1); return route.fulfill({ status: 206, headers: { ...base, 'content-range': `bytes ${a}-${z}/${body.length}` }, body: body.subarray(a, z + 1) }); }
      return route.fulfill({ status: 200, headers: base, body });
    }
    if (url.hostname === 'sb.standin.test') {
      state.rpc.push(url.pathname + (route.request().postData() ? ' ' + route.request().postData() : ''));
      // STAND-IN storage: an upload is answered with ok (or 500 when storageFail), and a public url serves the small PNG.
      if (/\/storage\/v1\/object\/public\//.test(url.pathname)) return route.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(path.join(process.env.OV_ASSETS || path.join(__dirname, 'assets'), 'logo.png')) });
      if (/\/storage\/v1\/object\//.test(url.pathname)) { state.uploads = (state.uploads || 0) + 1; return route.fulfill(storageFail ? { status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ message: 'stand-in storage refused the upload' }) } : { status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ Key: 'standin', Id: 'standin' }) }); }
      if (/rpc\/video_events_by_contact/.test(url.pathname)) return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(rpcRows) });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' });
    }
    // STAND-IN pictures: any /img/ path of a prospect's (fake .example) site answers with a small PNG.
    if (/\.example$/.test(url.hostname) && /^\/img\//.test(url.pathname)) return route.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(path.join(process.env.OV_ASSETS || path.join(__dirname, 'assets'), 'logo.png')) });
    state.blocked.push(url.host + url.pathname);
    return route.abort();
  });
  await ctx.route('**/api/personalization/discover-assets**', async (route) => {
    const req = route.request(); state.researchCalls.push([req.method(), req.url(), req.postData() || '']);
    if (research) return research(route, state);
    return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'stand-in research service is off' }) });
  });
  await ctx.route(/\/api\/(?!personalization\/discover-assets)/, (route) => { state.blocked.push('api ' + new URL(route.request().url()).pathname); route.fulfill({ status: 404, contentType: 'application/json', body: '{}' }); });
  await page.goto(`${BASE}/harness.html`);
  if (saved) await page.evaluate((s) => { window.__ovSaved = s; }, saved);
  if (events) await page.evaluate((e) => { window.__ovEvents = e; }, events);
  if (hostFail) await page.evaluate((m) => { window.__ovCreatePageFail = m; }, hostFail);
  const frame = page.frameLocator('#studio');
  await frame.locator('[data-outreach-prospects], [data-outreach-continue], button:has-text("Record"), h1, h2').first().waitFor({ timeout: 30000 });
  const f = page.frames().find((x) => x !== page.mainFrame());
  return { ctx, page, frame: f, loc: frame, state };
}
/** After a reload the iframe is a new frame object. */
async function reopen(s) {
  await s.page.reload(); await s.page.waitForSelector('#studio'); await s.page.waitForTimeout(1500);
  s.frame = s.page.frames().find((x) => x !== s.page.mainFrame());
  await s.frame.waitForSelector('button', { timeout: 30000 });
  return s;
}

/** Click a stepper pill by its step name. */
async function gotoStep(s, name) { await s.frame.locator(`button:has(span:text-is("${name}"))`).first().click(); await s.page.waitForTimeout(400); }

function recorder(file) {
  const results = [];
  const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail: ok ? '' : String(detail) }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? '  [' + detail + ']' : ''}`); };
  const finish = (extra = {}) => {
    const out = { spec: file, ranAt: new Date().toISOString(), note: 'Real Chromium (Playwright) against the built studio. Host page, user, saved profiles, research service, Supabase rpc and media are STAND-INS; nothing left the machine.', passed: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, results, ...extra };
    fs.writeFileSync(path.join(RESULTS, `${file}.json`), JSON.stringify(out, null, 2));
    console.log(`\n${out.passed} passed, ${out.failed} failed -> docs/outreach/browser-results/${file}.json`);
    return out.failed === 0;
  };
  return { check, finish, results };
}

async function shot(page, name, view) { await page.screenshot({ path: path.join(SHOTS, `${name}-${view}.png`), fullPage: false }); }

/** Scroll a card to the top of the studio's scroll area, then take a viewport screenshot (desktop or phone width). */
async function shotCard(s, selector, name, view) {
  await s.frame.evaluate((sel) => { const e = document.querySelector(sel); if (e) { e.scrollIntoView({ block: 'start' }); const sc = document.querySelector('.studio-short-body'); if (sc) sc.scrollTop -= 8; } }, selector);
  await s.page.waitForTimeout(250);
  await shot(s.page, name, view);
}
/** The page has no horizontal overflow inside the studio frame (phone width check). */
async function noOverflow(s) { return s.frame.evaluate(() => { const d = document.documentElement; const sc = document.querySelector('.studio-short-body'); return { doc: d.scrollWidth - d.clientWidth, scroller: sc ? sc.scrollWidth - sc.clientWidth : 0 }; }); }

module.exports = { RPC_ROWS, manyContacts, reopen, shotCard, noOverflow, researchStandin, researchBody, chromium, BASE, PROSPECTS, VIDEO, baseDraft, campaignFor, openStudio, gotoStep, recorder, shot, VIEWS, SHOTS };
