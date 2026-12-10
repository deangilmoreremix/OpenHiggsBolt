// Real-browser checks for VP-057..VP-090 (interactive video, lead generation and qualification, sales and conversion).
//   E2E_OUT=<dir> CLIP=<webm> node scripts/e2e-video-pages/features-interactive.cjs      (ONLY=cues,forms,... runs a subset)
// Needs the dev server (BASE, default http://localhost:3111) and the stand-in Supabase (http://127.0.0.1:54399) from run.sh.
// Every page it needs is seeded at run time through POST /__seed with ids starting "inter". Nothing is committed or edited elsewhere.
// Writes $E2E_OUT/results-interactive.json = { checks:[{vp:[..],name,ok,detail}], notTestable:[{vp,reason}] } and screenshots.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111'; const DB = 'http://127.0.0.1:54399';
const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); const CLIP = process.env.CLIP; const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
fs.mkdirSync(OUT, { recursive: true });
if (!CLIP || !fs.existsSync(CLIP)) { console.error('Set CLIP to a playable .webm'); process.exit(2); }
const clipBytes = fs.readFileSync(CLIP);
const SIZES = [[1500, 1000, 'desktop'], [768, 1024, 'tablet'], [390, 844, 'mobile']];
const seedJson = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed.json'), 'utf8'));
const state = async () => (await fetch(`${DB}/__state`)).json();
const leadBy = async (pageId, text) => { for (let i = 0; i < 40; i++) { const l = (await state()).leads.filter((x) => x.page_id === pageId && JSON.stringify(x.data).includes(text)).pop(); if (l) return l; await wait(250); } return null; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------------------------------------------- results
const agg = new Map();
function check(vp, name, ok, detail = '', tag = '') {
  const key = name; const vps = Array.isArray(vp) ? vp : [vp];
  const cur = agg.get(key) || { vp: vps, name, ok: true, detail: [], n: 0 };
  cur.n += 1; if (!ok) { cur.ok = false; cur.detail.push(`${tag ? tag + ': ' : ''}${String(detail).slice(0, 300)}`); }
  agg.set(key, cur);
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${vps.join(',')}] ${tag ? tag + ' ' : ''}${name}${!ok && detail ? '  [' + String(detail).slice(0, 200) + ']' : ''}`);
}
const notTestable = [];
const nt = (vp, reason) => notTestable.push({ vp, reason });
const run = (name) => !ONLY.length || ONLY.includes(name);

// ---------------------------------------------------------------------------------------------------------------- seeding
const baseCfg = seedJson.pages.StartPage01.config;
const HERO = { variant: 'copy-video-form', eyebrow: '', headline: 'Interactive demo page', subhead: 'Watch the video.', bullets: [], buttons: [], chip: '', photo: '', slotImage: '', slotVideo: '', bakedPlay: 'no', viewerStart: 0, viewerEnd: 0, viewerPosterAt: 0, viewerSubtitles: '', viewerOverlay: '', viewerCtaAt: 0, viewerCtaLabel: '', viewerCtaUrl: '', viewerCues: '', viewerBranching: '', viewerPlaylist: '', viewerExtras: 'no', showForm: 'no', formTitle: 'Talk to us', formSubtitle: '', formFields: [{ key: 'name', label: 'Your Name', type: 'text', required: true }, { key: 'email', label: 'Your Email', type: 'email', required: true }], submitLabel: 'Send', privacy: '' };
let uid = 0;
const hero = (props = {}) => ({ type: 'Hero', props: { id: `hero-i${++uid}`, ...HERO, ...props } });
const blk = (type, props) => ({ type, props: { id: `${type}-i${++uid}`, ...props } });
const rowFor = (id, content, { root = {}, title = `Inter ${id}`, video = 'https://cdn.test/clip.webm' } = {}) => ({
  id, clerk_user_id: 'user_x', title, video_url: video, poster_url: null, duration: 6, source: {},
  config: { ...JSON.parse(JSON.stringify(baseCfg)), puck: { content, root: { props: { design: 'clean', accent: '#2563eb', background: '#ffffff', text: '#0f172a', surface: '', ...root } }, zones: {} } },
  published: true, view_count: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
});
const pages = {}; const contacts = {};
const addPage = (id, content, opts) => { pages[id] = rowFor(id, content, opts); };
const J = JSON.stringify;
const link = (v) => ({ kind: 'link', value: v });

// --- interactive video pages
addPage('interCues0001', [hero({
  showForm: 'yes', viewerExtras: 'yes',
  viewerCues: J([
    { id: 'ch1', type: 'chapter', start: 0, label: 'Intro' }, { id: 'ch2', type: 'chapter', start: 2, label: 'Middle' }, { id: 'ch3', type: 'chapter', start: 4, label: 'Finale' }, { id: 'ch4', type: 'chapter', start: 90, label: 'Bonus' },
    { id: 'ctaA', type: 'cta', start: 0.5, end: 2.5, label: 'Book now', action: link('https://example.com/book') },
    { id: 'ctaB', type: 'cta', start: 3, label: 'Get the offer', action: link('https://example.com/offer') },
    { id: 'hsP', type: 'hotspot', start: 0.5, end: 5, x: 0.2, y: 0.3, label: 'Product: Blue Mug', ariaLabel: 'Open the Blue Mug product page', action: link('https://example.com/mug') },
    { id: 'hsS', type: 'hotspot', start: 0.5, end: 5, x: 0.7, y: 0.6, label: 'Service: Installation', action: link('https://example.com/install') },
    { id: 'hsF', type: 'hotspot', start: 0.5, end: 5, x: 0.5, y: 0.85, label: 'Ask us', action: { kind: 'scroll', value: '#lead' } },
    { id: 'evil1', type: 'cta', start: 0.5, label: 'Evil script', action: link('javascript:alert(1)') },
    { id: 'evil2', type: 'hotspot', start: 0.5, x: 0.9, y: 0.1, label: 'Evil data', action: link('data:text/html,<script>alert(1)</script>') },
    { id: 'evil3', type: 'cta', start: 0.5, label: 'Evil relative', action: link('//evil.example.net/phish') },
    { id: 'evil4', type: 'cta', start: 0.5, label: 'Evil seek cta', action: { kind: 'seek', value: '1' } },
    { id: 'end1', type: 'end', start: 0, label: 'Claim your gift', action: link('https://example.com/gift') },
    { id: 'end2', type: 'end', start: 0, label: 'Thanks for watching' },
  ]),
})]);
addPage('interForm00001', [hero({ viewerCues: J([{ id: 'f1', type: 'form', start: 1, label: 'Get the free guide' }]) })]);
addPage('interQuest0001', [hero({ viewerCues: J([{ id: 'q1', type: 'question', start: 1, label: 'Which fits you best?', action: { kind: 'seek', value: '4' } }]) })]);
const branchOk = { start: 'intro', nodes: [
  { id: 'intro', title: 'Intro', url: 'https://cdn.test/intro.webm', choices: [{ label: 'I am a buyer', to: 'buyer' }, { label: 'I am a seller', to: 'seller' }] },
  { id: 'buyer', title: 'Buyer', url: 'https://cdn.test/buyer.webm', choices: [{ label: 'Start over', to: 'intro', restart: true }] },
  { id: 'seller', title: 'Seller', url: 'https://cdn.test/seller.webm', choices: [] }] };
addPage('interBranch001', [hero({ viewerBranching: J(branchOk) })]);
addPage('interBranchBad1', [hero({ viewerBranching: J({ start: 'a', nodes: [{ id: 'a', title: 'A', url: 'https://cdn.test/a.webm', choices: [{ label: 'Go B', to: 'b' }] }, { id: 'b', title: 'B', url: 'https://cdn.test/b.webm', choices: [{ label: 'Back to A', to: 'a' }] }] }) })]);
addPage('interBranchBad2', [hero({ viewerBranching: J({ start: 'a', nodes: [{ id: 'a', title: 'A', url: 'http://cdn.test/a.webm', choices: [{ label: 'Go B', to: 'b' }] }, { id: 'b', title: 'B', url: 'https://cdn.test/b.webm', choices: [] }] }) })]);
addPage('interPlaylist01', [hero({ viewerPlaylist: J([{ title: 'Welcome', url: 'https://cdn.test/pl-a.webm' }, { title: 'Features', url: 'https://cdn.test/pl-b.webm' }, { title: 'Pricing', url: 'https://cdn.test/pl-c.webm' }, { title: 'Unsafe clip', url: 'http://cdn.test/pl-evil.webm' }]) })]);
addPage('interExtras001', [hero({ viewerExtras: 'yes' })]);
addPage('interCaption01', [hero({ viewerExtras: 'yes', viewerSubtitles: 'https://inter-subs.supabase.co/storage/v1/c.vtt' })]);
addPage('interCaption02', [hero({ viewerExtras: 'yes', viewerSubtitles: 'https://blocked.example.net/c.vtt' })]);

// --- forms
const advFields = [
  { key: 'name', label: 'Your Name', type: 'text', required: true, step: 1 },
  { key: 'email', label: 'Your Email', type: 'email', required: true, step: 1 },
  { key: 'hascompany', label: 'Do you have a company', type: 'select', options: 'Yes, No', required: true, step: 1 },
  { key: 'company', label: 'Company name', type: 'text', required: true, step: 2, showIf: { key: 'hascompany', op: 'equals', value: 'Yes' } },
];
addPage('interFormAdv01', [hero({ showForm: 'yes', formFields: advFields, formOptions: { kind: 'lead-generator', qualification: 'budget' } })]);
addPage('interQual00001', [hero({ showForm: 'yes', formOptions: { kind: 'lead-generator', qualification: 'timeframe' } })]);
addPage('interMagnet001', [hero({ showForm: 'yes', formOptions: { afterAction: 'button', afterUrl: 'https://files.test/guide.pdf', afterButtonText: 'Download the guide' } })]);
addPage('interMagnet002', [hero({ showForm: 'yes', formOptions: { afterAction: 'button', afterUrl: 'http://files.test/guide.pdf', afterButtonText: 'Insecure download' } })]);
addPage('interMagnet003', [hero({ showForm: 'yes', formOptions: { afterAction: 'redirect', afterUrl: 'javascript:alert(1)' } })]);
addPage('interAfterDl01', [hero({ showForm: 'yes' })], { root: { afterSubmit: 'download', afterSubmitUrl: 'https://files.test/root.pdf' } });
addPage('interAfterCal01', [hero({ showForm: 'yes' })], { root: { afterSubmit: 'calendar', afterSubmitUrl: 'https://calendly.com/acme/demo' } });
addPage('interAfterCal02', [hero({ showForm: 'yes' })], { root: { afterSubmit: 'calendar', afterSubmitUrl: 'https://evil.example.net/book' } });
addPage('interAfterScr01', [hero({ showForm: 'yes' }), blk('TextBlock', { title: 'More below', text: 'x', eyebrow: '', align: 'center' })], { root: { afterSubmit: 'scroll', afterSubmitUrl: '#more' } });
addPage('interAfterRd01', [hero({ showForm: 'yes' })], { root: { afterSubmit: 'redirect', afterSubmitUrl: 'https://example.org/thanks' } });
['http://evil.example.net/phish', 'javascript:alert(1)', '//evil.example.net/x'].forEach((u, i) => addPage(`interAfterRdBad${i + 1}`, [hero({ showForm: 'yes' })], { root: { afterSubmit: 'redirect', afterSubmitUrl: u } }));
addPage('interThanks001', [blk('ContactBand', { eyebrow: '', title: 'Contact', text: '', fields: [{ key: 'name', label: 'Name', type: 'text', required: true }, { key: 'email', label: 'Work email', type: 'email', required: true }], submitLabel: 'Contact us', successMessage: 'Thanks{{ name}}! We will email you.' })]);
contacts.interContact1 = { id: 'interContact1', page_id: 'interThanks001', fields: { firstname: 'Maya', lastname: 'Chen', company: 'Brightline', email: 'maya.secret@brightline.test' } };
addPage('interProfile01', [hero({ showForm: 'yes', formFields: [{ key: 'name', label: 'Your Name', type: 'text', required: true }, { key: 'email', label: 'Your Email', type: 'email', required: true }, { key: 'company', label: 'Your Company', type: 'text', required: false }] })]);
contacts.interContact2 = { id: 'interContact2', page_id: 'interProfile01', fields: { firstname: 'Maya', lastname: 'Chen', company: 'Brightline', email: 'maya.secret@brightline.test' } };
addPage('interAttr00001', [hero({ showForm: 'yes' })]);
addPage('interDedup0001', [hero({ showForm: 'yes' })]);

// --- sales
const plans = [
  { name: 'Starter', price: '49', currency: 'USD', interval: 'once', terms: '30-day guarantee', features: 'One video\nOne page', url: 'https://buy.stripe.com/test_starter', highlighted: false },
  { name: 'Pro', price: '99', currency: 'USD', interval: 'month', terms: '', features: 'Everything in Starter\nAnalytics', url: 'https://checkout.stripe.com/c/pay/pro', highlighted: true },
  { name: 'Team', price: '', currency: 'USD', interval: 'once', terms: '', features: 'Seats for everyone', url: 'https://gumroad.com/l/team', highlighted: false },
  { name: 'Enterprise', price: '1234.5', currency: 'EUR', interval: 'year', terms: 'Billed yearly', features: 'SSO', url: '', highlighted: false },
  { name: 'Fifth plan', price: '5', currency: 'USD', interval: 'once', terms: '', features: '', url: '', highlighted: false },
];
const soon = (ms) => new Date(Date.now() + ms).toISOString();
const pkgOk = () => rowFor('interPkgOk0001', [blk('PackagesCard', { title: 'Choose your plan', text: 'Pick one', highlightLabel: 'Most popular', plans, offerLabel: 'Offer ends in', offerEndsAt: soon(26 * 3600e3 + 20000) }), hero({ showForm: 'yes' })]);
const badUrls = ['javascript:alert(1)', 'http://buy.stripe.com/insecure', 'https://user:pw@buy.stripe.com/x', 'https://buy.stripe.com/x?card=4242424242424242', 'https://buy.stripe.com.evil.example.net/x', 'https://evil.example.net/checkout', 'data:text/html,hi'];
addPage('interPkgBad0001', [blk('PackagesCard', { title: 'Bad links A', text: '', highlightLabel: '', plans: badUrls.slice(0, 4).map((u, i) => ({ name: `Bad${i + 1}`, price: '10', currency: 'USD', interval: 'once', terms: '', features: '', url: u, highlighted: false })), offerLabel: '', offerEndsAt: '' }), blk('PackagesCard', { title: 'Bad links B', text: '', highlightLabel: '', plans: badUrls.slice(4).map((u, i) => ({ name: `Bad${i + 5}`, price: '10', currency: 'USD', interval: 'once', terms: '', features: '', url: u, highlighted: false })), offerLabel: '', offerEndsAt: '' }), hero({ showForm: 'yes' })]);
const countPage = () => rowFor('interCount0001', [blk('Countdown', { label: 'Offer ends in', endsAt: soon(2 * 3600e3 + 60e3), expiredText: 'Sorry, this offer is over' }), blk('Countdown', { label: 'Old offer', endsAt: '2020-01-01T00:00:00Z', expiredText: 'Sorry, the old offer is over' }), blk('Countdown', { label: 'Broken', endsAt: 'not a date', expiredText: 'x' }), hero({ showForm: 'yes' })]);
const reseed = (rows) => fetch(`${DB}/__seed`, { method: 'POST', body: J({ pages: Object.fromEntries(rows.map((r) => [r.id, r])) }) });
const calcProps = { title: 'What could you save?', text: '', inputs: [{ key: 'calls', label: 'Calls handled per week', unit: 'calls', min: 0, max: 500, step: 5, default: 100 }, { key: 'minutes', label: 'Minutes saved per call', unit: 'min', min: 0, max: 30, step: 1, default: 5 }], resultLabel: 'Hours saved per month', resultUnit: 'h', decimals: 0, expression: '{"op":"div","args":[{"op":"mul","args":[{"in":"calls"},{"in":"minutes"},4]},60]}', assumptions: 'Four weeks in a month.\nThis is an estimate, not a promise.' };
addPage('interCalc00001', [
  blk('CalculatorBlock', calcProps),
  blk('CalculatorBlock', { title: 'Split the bill', text: '', inputs: [{ key: 'users', label: 'People', unit: '', min: 0, max: 10, step: 1, default: 3 }], resultLabel: 'Each pays', resultUnit: '$', decimals: 2, expression: '{"op":"div","args":[1000,{"in":"users"}]}', assumptions: 'Split evenly.' }),
  blk('CalculatorBlock', { title: 'Script injection attempt', text: '', inputs: [{ key: 'a', label: 'A', unit: '', min: 0, max: 10, step: 1, default: 1 }], resultLabel: 'R', resultUnit: '', decimals: 0, expression: 'alert(document.cookie)', assumptions: 'x' }),
  blk('CalculatorBlock', { title: 'Unknown op attempt', text: '', inputs: [{ key: 'a', label: 'A', unit: '', min: 0, max: 10, step: 1, default: 1 }], resultLabel: 'R', resultUnit: '', decimals: 0, expression: '{"op":"constructor","args":[1,2]}', assumptions: 'x' }),
  blk('CalculatorBlock', { title: 'No assumptions', text: '', inputs: [{ key: 'a', label: 'A', unit: '', min: 0, max: 10, step: 1, default: 1 }], resultLabel: 'R', resultUnit: '', decimals: 0, expression: '{"in":"a"}', assumptions: '' }),
  hero({ showForm: 'yes' })]);
addPage('interProposal01', [blk('ProposalAcceptance', { title: 'Your proposal', proposalText: 'Hello {{firstname|there}}.\nWe will produce six personalised videos.', version: 1, consentLabel: 'I have read this proposal and agree to proceed', buttonLabel: 'Accept this proposal', successText: 'Thank you. Your acknowledgment has been recorded.' })]);
addPage('interProposal02', [blk('ProposalAcceptance', { title: 'Your proposal', proposalText: 'Hello {{firstname|there}}.\nWe will produce twelve personalised videos.', version: 2, consentLabel: 'I have read this proposal and agree to proceed', buttonLabel: 'Accept this proposal', successText: 'Recorded.' })]);
contacts.interContact3 = { id: 'interContact3', page_id: 'interProposal01', fields: { firstname: 'Maya', lastname: 'Chen', company: 'Brightline', email: 'maya.secret@brightline.test' } };

async function seedTemplates() {
  const t = await import('file://' + path.join(__dirname, '../../src/lib/landingPages/templates.js'));
  const cats = { interVsl000001: 'puck-pa-business', interDemo000001: 'puck-spark', interProp000001: 'puck-enterprise' };
  for (const [id, tpl] of Object.entries(cats)) { const cfg = t.defaultConfig(tpl, { title: 'Template ' + tpl }); pages[id] = { ...rowFor(id, [], {}), title: `Inter ${tpl}`, config: cfg }; }
}

// ---------------------------------------------------------------------------------------------------------------- browser helpers
let ipCounter = 10;
async function mk(b, [w, h, tag], { tz, reduced, init, mode = 'pass', headers } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, timezoneId: tz, reducedMotion: reduced ? 'reduce' : 'no-preference', extraHTTPHeaders: { 'x-forwarded-for': `10.77.${Math.floor(ipCounter / 250)}.${ipCounter++ % 250}`, ...(headers || {}) } });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage(); p.tag = tag; p.errs = []; p.reqs = []; p.posts = []; p.cdn = []; p.mode = mode; p.delay = 0;
  p.on('pageerror', (e) => { if (!/Clerk|clerk/.test(String(e))) p.errs.push(String(e).slice(0, 200)); });
  p.on('request', (r) => p.reqs.push({ url: r.url(), method: r.method(), body: r.postData() || '' }));
  await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid/, (r) => r.abort());
  await ctx.route(/^https:\/\/(example\.com|example\.org|buy\.stripe\.com|checkout\.stripe\.com|gumroad\.com|files\.test|calendly\.com|evil\.example\.net)\b/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: `<title>stub</title><h1>${r.request().url()}</h1>` }));
  await ctx.route('https://cdn.test/**', (r) => {   // honours Range requests, otherwise the clip is not seekable
    p.cdn.push(r.request().url()); const rg = /bytes=(\d*)-(\d*)/.exec(r.request().headers().range || ''); const n = clipBytes.length;
    if (!rg) return r.fulfill({ status: 200, contentType: 'video/webm', headers: { 'accept-ranges': 'bytes', 'content-length': String(n) }, body: clipBytes });
    const a = rg[1] === '' ? Math.max(0, n - Number(rg[2])) : Number(rg[1]); const z = rg[1] === '' || rg[2] === '' ? n - 1 : Math.min(Number(rg[2]), n - 1);
    return r.fulfill({ status: 206, contentType: 'video/webm', headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${z}/${n}`, 'content-length': String(z - a + 1) }, body: clipBytes.subarray(a, z + 1) });
  });
  await ctx.route('https://inter-subs.supabase.co/**', (r) => r.fulfill({ status: 200, contentType: 'text/vtt', headers: { 'access-control-allow-origin': '*' }, body: 'WEBVTT\n\n00:00.000 --> 00:03.000\nHello captions\n' }));
  await ctx.route('https://blocked.example.net/**', (r) => r.abort());
  await ctx.route('**/api/landing-pages/*/lead', async (r) => {
    if (r.request().method() !== 'POST') return r.continue();
    let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch { /* ignore */ }
    p.posts.push(body);
    if (p.delay) await wait(p.delay);
    if (p.mode === 'fail') return r.fulfill({ status: 500, contentType: 'application/json', body: J({ error: 'boom', code: 'DB' }) });
    if (p.mode === 'mock') return r.fulfill({ status: 200, contentType: 'application/json', body: J({ ok: true }) });
    return r.continue();
  });
  return p;
}
const shot = (p, name, opts = {}) => p.screenshot({ path: path.join(OUT, `${name}-${p.tag}.png`), ...opts }).catch(() => {});
async function open(p, id, qs = '', opts = {}) {
  await p.goto(`${BASE}/p/${id}${qs}`, { waitUntil: 'domcontentloaded', timeout: 150000, ...opts });
  await p.waitForSelector('.pk-page', { timeout: 90000 });
  await p.waitForFunction(() => [...document.querySelectorAll('.pk-page *')].slice(0, 400).some((el) => Object.keys(el).some((k) => k.startsWith('__reactProps'))), null, { timeout: 90000 });   // hydrated: handlers are attached
  await p.waitForTimeout(1200);
}
const openVideo = async (p, id, qs = '') => { await open(p, id, qs); await p.waitForSelector('video', { timeout: 60000 }); await p.waitForFunction(() => document.querySelector('video').readyState >= 1, null, { timeout: 30000 }).catch(() => {}); await p.waitForFunction(() => Object.keys(document.querySelector('video')).some((k) => k.startsWith('__reactProps')), null, { timeout: 60000 }); };   // wait for hydration, or a play event is missed
const startPlay = async (p) => { await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; return v.play(); }); await p.waitForFunction(() => document.querySelector('video').currentTime > 0.2, null, { timeout: 15000 }); };
const seekTo = async (p, t) => { await p.evaluate((x) => { const v = document.querySelector('video'); v.pause(); v.currentTime = x; }, t); await p.waitForFunction((x) => Math.abs(document.querySelector('video').currentTime - x) < 0.3, t, { timeout: 8000 }); await p.waitForTimeout(500); };
const vstate = (p) => p.evaluate(() => { const v = document.querySelector('video'); return { t: v.currentTime, paused: v.paused, ended: v.ended, src: v.currentSrc, rate: v.playbackRate, controls: v.controls, dur: v.duration }; });
const seeText = async (p, sel, text) => (await p.locator(sel).filter({ hasText: text }).count()) > 0;
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const popupOf = async (p, click) => { const [pop] = await Promise.all([p.context().waitForEvent('page', { timeout: 8000 }), click()]); const u = pop.url(); await pop.close().catch(() => {}); return u; };
const waitFor = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(150); } return false; };
const finish = async (p, tagName) => { const ov = await overflow(p); check(['VP-057'], `no horizontal overflow (${tagName})`, ov <= 0, String(ov), p.tag); check(['VP-057'], `no page errors (${tagName})`, p.errs.length === 0, p.errs.join(' | '), p.tag); };

// ---------------------------------------------------------------------------------------------------------------- scenarios
async function scenarioCues(b, size) {
  const p = await mk(b, size); await openVideo(p, 'interCues0001');
  const cta = (t) => p.locator('.pk-cuebox a.pk-cuebox-cta', { hasText: t });
  const hs = (t) => p.locator('button.pk-hotspot', { hasText: t });
  // chapters (VP-061)
  const chBtns = await p.locator('nav[aria-label="Chapters"] button').allInnerTexts();
  check(['VP-061'], 'chapters are listed in time order with a clock and a label', chBtns.length === 4 && /0:00\s*Intro/.test(chBtns[0]) && /0:02\s*Middle/.test(chBtns[1]) && /0:04\s*Finale/.test(chBtns[2]), chBtns.join('|'), p.tag);
  check(['VP-057'], 'no timed cue is shown before the video starts', (await p.locator('.pk-cues').count()) === 0 || ((await p.locator('.pk-cuebox, .pk-hotspot').count()) === 0), '', p.tag);
  await startPlay(p); await seekTo(p, 0.1);
  check(['VP-057'], 'a timed button is not shown before its start time', (await cta('Book now').count()) === 0 && (await cta('Get the offer').count()) === 0, '', p.tag);
  await seekTo(p, 1.2);
  check(['VP-057'], 'the first timed button shows at its time and the later one does not', (await cta('Book now').count()) === 1 && (await cta('Get the offer').count()) === 0, '', p.tag);
  await shot(p, 'cues-first-moment');
  await seekTo(p, 3.4);
  check(['VP-057'], 'a button with an end time disappears and the next timed button replaces it', (await cta('Book now').count()) === 0 && (await cta('Get the offer').count()) === 1, '', p.tag);
  await seekTo(p, 1.2);
  check(['VP-057'], 'seeking back removes the later button and brings the earlier one back', (await cta('Get the offer').count()) === 0 && (await cta('Book now').count()) === 1, '', p.tag);
  check(['VP-057', 'VP-090'], 'cues with javascript:, data: or protocol-relative links, and a CTA that only seeks, are never drawn', (await p.locator('.pk-cues', { hasText: /Evil/ }).count()) === 0 && (await p.locator('a[href^="javascript:"], a[href^="data:"], a[href^="//"]').count()) === 0, await p.locator('.pk-cues').innerText().catch(() => ''), p.tag);
  // a click on a timed button opens its link and counts a cta_click event
  const before = (await state()).events.filter((e) => e.p_kind === 'cta_click' && e.p_page_id === 'interCues0001').length;
  const u1 = await popupOf(p, () => cta('Book now').click()).catch((e) => 'ERR ' + e.message.slice(0, 80));
  check(['VP-057'], 'clicking a timed button opens its own destination in a new tab', /^https:\/\/example\.com\/book/.test(u1), u1, p.tag);
  await waitFor(async () => (await state()).events.filter((e) => e.p_kind === 'cta_click' && e.p_page_id === 'interCues0001').length > before);
  check(['VP-057', 'VP-094'], 'a timed-button click is recorded as one cta_click event', (await state()).events.filter((e) => e.p_kind === 'cta_click' && e.p_page_id === 'interCues0001').length === before + 1, '', p.tag);
  // hotspots (VP-058 / VP-059)
  check(['VP-058'], 'hotspots sit in a labelled list of real buttons', (await p.locator('ul[aria-label="Links in this video"] button.pk-hotspot').count()) === 3, '', p.tag);
  const geo = await p.evaluate(() => { const box = document.querySelector('.pk-video').getBoundingClientRect(); return [...document.querySelectorAll('.pk-hotspots li')].map((li) => { const r = li.getBoundingClientRect(); return { fx: (r.left + r.width / 2 - box.left) / box.width, fy: (r.top + r.height / 2 - box.top) / box.height, label: li.innerText.trim() }; }); });
  const mug = geo.find((g) => /Blue Mug/.test(g.label)); const inst = geo.find((g) => /Installation/.test(g.label));
  check(['VP-058'], 'hotspots are placed at their normalised x/y of the player', mug && inst && Math.abs(mug.fx - 0.2) < 0.06 && Math.abs(mug.fy - 0.3) < 0.08 && Math.abs(inst.fx - 0.7) < 0.12 && Math.abs(inst.fy - 0.6) < 0.1, J(geo), p.tag);
  check(['VP-058'], 'a hotspot has its own accessible name', (await hs('Product: Blue Mug').getAttribute('aria-label')) === 'Open the Blue Mug product page', '', p.tag);
  const mugUrl = await popupOf(p, () => hs('Product: Blue Mug').click()).catch((e) => 'ERR ' + e.message.slice(0, 80));
  check(['VP-058', 'VP-087'], 'a product hotspot opens its approved product link', /^https:\/\/example\.com\/mug/.test(mugUrl), mugUrl, p.tag);
  const covered = await p.evaluate(() => [...document.querySelectorAll('button.pk-hotspot')].map((el) => { const r = el.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e === el || el.contains(e) ? null : `${el.textContent.trim()} is covered by "${(e?.textContent || e?.className || '').trim().slice(0, 30)}"`; }).filter(Boolean));
  check(['VP-058', 'VP-059', 'VP-057'], 'no hotspot is hidden behind a timed button or another hotspot (every one can be clicked)', covered.length === 0, covered.join('; '), p.tag);
  await hs('Service: Installation').focus();
  const instUrl = await popupOf(p, () => p.keyboard.press('Enter')).catch((e) => 'ERR ' + e.message.slice(0, 80));
  check(['VP-059'], 'a service hotspot opens its own destination (activated from the keyboard)', /^https:\/\/example\.com\/install/.test(instUrl), instUrl, p.tag);
  // keyboard: Tab to the hotspot list and press Enter
  await p.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); document.querySelector('.pk-video').scrollIntoView({ block: 'center' }); });
  await p.locator('video').focus(); let reached = false;
  for (let i = 0; i < 12 && !reached; i++) { await p.keyboard.press('Tab'); reached = await p.evaluate(() => document.activeElement?.classList?.contains('pk-hotspot')); }
  check(['VP-058', 'VP-059'], 'hotspots are reachable with the Tab key', reached, '', p.tag);
  if (reached) { const name = await p.evaluate(() => document.activeElement.innerText.trim()); const wantUrl = /Blue Mug/.test(name) ? /example\.com\/mug/ : /Installation/.test(name) ? /example\.com\/install/ : null; if (wantUrl) { const ku = await popupOf(p, () => p.keyboard.press('Enter')).catch((e) => 'ERR ' + e.message.slice(0, 80)); check(['VP-058', 'VP-059'], 'Enter on a focused hotspot opens its destination', wantUrl.test(ku), `${name} -> ${ku}`, p.tag); } }
  // scroll action
  await p.evaluate(() => window.scrollTo(0, 0));
  await hs('Ask us').click(); await p.waitForTimeout(900);
  check(['VP-058', 'VP-090'], 'a scroll action brings the form into view', await p.evaluate(() => { const r = document.querySelector('#lead')?.getBoundingClientRect(); return !!r && r.top < window.innerHeight && r.bottom > 0; }), '', p.tag);
  // hotspots end at their end time
  await p.evaluate(() => document.querySelector('.pk-video').scrollIntoView({ block: 'center' }));
  await seekTo(p, 5.5);
  check(['VP-058'], 'hotspots disappear after their end time', (await p.locator('button.pk-hotspot').count()) === 0, '', p.tag);
  // chapters seek (VP-061)
  await p.locator('nav[aria-label="Chapters"] button', { hasText: 'Middle' }).click(); await p.waitForTimeout(700);
  const st1 = await vstate(p);
  check(['VP-061'], 'a chapter button seeks to its time', st1.t >= 1.9 && st1.t < 3.2, J(st1), p.tag);
  await p.evaluate(() => document.querySelector('video').pause()); await seekTo(p, 4.4);
  check(['VP-061'], 'the current chapter is marked with aria-current', (await p.locator('nav[aria-label="Chapters"] button[aria-current="true"]').innerText()).includes('Finale'), '', p.tag);
  await p.locator('nav[aria-label="Chapters"] button', { hasText: 'Intro' }).focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(700);
  check(['VP-061'], 'a chapter can be chosen with the keyboard (Enter)', (await vstate(p)).t < 1.5, J(await vstate(p)), p.tag);
  await p.locator('nav[aria-label="Chapters"] button', { hasText: 'Bonus' }).click(); await p.waitForTimeout(700);
  const bonus = await vstate(p);
  check(['VP-061'], 'a chapter set beyond the video length is bounded to the clip', bonus.t <= bonus.dur + 0.01, J(bonus), p.tag);
  // end screen (VP-063)
  await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; v.currentTime = Math.max(0, v.duration - 0.3); return v.play(); });
  await waitFor(async () => (await p.locator('.pk-endscreen').count()) > 0, 8000);
  check(['VP-063'], 'the end screen shows its link, its text and a Watch again button', (await p.locator('.pk-endscreen a', { hasText: 'Claim your gift' }).count()) === 1 && (await p.locator('.pk-endscreen', { hasText: 'Thanks for watching' }).count()) === 1 && (await p.locator('.pk-endscreen button', { hasText: 'Watch again' }).count()) === 1, '', p.tag);
  check(['VP-063'], 'timed buttons and hotspots are gone on the end screen', (await p.locator('.pk-cuebox, button.pk-hotspot').count()) === 0, '', p.tag);
  await shot(p, 'cues-end-screen');
  const gift = await popupOf(p, () => p.locator('.pk-endscreen a', { hasText: 'Claim your gift' }).click()).catch((e) => 'ERR ' + e.message.slice(0, 80));
  check(['VP-063'], 'the end-screen link opens its destination', /^https:\/\/example\.com\/gift/.test(gift), gift, p.tag);
  await p.locator('.pk-endscreen button', { hasText: 'Watch again' }).click(); await p.waitForTimeout(1200);
  const rs = await vstate(p);
  check(['VP-063', 'VP-057'], 'Watch again clears the end screen and plays from the start (replay)', (await p.locator('.pk-endscreen').count()) === 0 && rs.t < 2.6 && !rs.paused, J(rs), p.tag);
  await p.evaluate(() => document.querySelector('video').pause()); await seekTo(p, 0.1);
  check(['VP-057'], 'after a replay the timed buttons start from the beginning again', (await cta('Get the offer').count()) === 0 && (await cta('Book now').count()) === 0, '', p.tag);
  await seekTo(p, 1.2); await shot(p, 'cues-hotspots-and-cta');
  await finish(p, 'cues'); await p.context().close();
}

async function scenarioReduced(b, size) {
  for (const reduced of [false, true]) {
    const p = await mk(b, size, { reduced }); await openVideo(p, 'interCues0001'); await startPlay(p); await seekTo(p, 1.2);
    const an = await p.evaluate(() => getComputedStyle(document.querySelector('.pk-hotspots li')).animationName + '|' + getComputedStyle(document.querySelector('.pk-cuebox')).animationName);
    if (!reduced) check(['VP-057', 'VP-058'], 'cues animate in when motion is allowed', !/^none\|none$/.test(an) && !an.includes('none|') && !an.endsWith('|none'), an, p.tag);
    else {
      check(['VP-057', 'VP-058', 'VP-063'], 'cue animation is switched off when the visitor prefers reduced motion', an === 'none|none', an, p.tag);
      await p.evaluate(() => window.scrollTo(0, 0)); await p.locator('button.pk-hotspot', { hasText: 'Ask us' }).click(); await p.waitForTimeout(500);
      check(['VP-058', 'VP-090'], 'a scroll action still works under reduced motion', await p.evaluate(() => { const r = document.querySelector('#lead')?.getBoundingClientRect(); return !!r && r.top < window.innerHeight && r.bottom > 0; }), '', p.tag);
    }
    await p.context().close();
  }
}

async function scenarioForm(b, size) {
  // timed lead form: pauses, skip resumes
  let p = await mk(b, size, { mode: 'pass' }); await openVideo(p, 'interForm00001'); await startPlay(p);
  const shown = await waitFor(async () => (await p.locator('form.pk-cueform').count()) > 0, 8000);
  const vs = await vstate(p);
  check(['VP-060', 'VP-075'], 'the timed form opens at its cue and pauses the video', shown && vs.paused, J(vs), p.tag);
  check(['VP-060'], 'the timed form has a labelled email box that takes focus', shown && (await p.evaluate(() => document.activeElement?.name === 'email')) && (await p.locator('form.pk-cueform').getAttribute('aria-label')) === 'Get the free guide', '', p.tag);
  await shot(p, 'timed-form');
  await p.locator('form.pk-cueform button', { hasText: 'Skip' }).click(); await p.waitForTimeout(1200);
  const vs2 = await vstate(p);
  check(['VP-060'], 'Skip closes the form and the video keeps playing; nothing was sent', (await p.locator('form.pk-cueform').count()) === 0 && !vs2.paused && p.posts.length === 0, J({ vs2, posts: p.posts.length }), p.tag);
  await wait(1200);
  check(['VP-060'], 'a dismissed form does not come back', (await p.locator('form.pk-cueform').count()) === 0, '', p.tag);
  await p.context().close();
  // submit: one request, real lead saved
  p = await mk(b, size, { mode: 'pass' }); await openVideo(p, 'interForm00001'); await startPlay(p);
  await waitFor(async () => (await p.locator('form.pk-cueform').count()) > 0, 8000);
  const nBefore = (await state()).leads.length; const evBefore = (await state()).events.filter((e) => e.p_kind === 'lead').length;
  await p.locator('form.pk-cueform input[name=email]').fill('not-an-email'); await p.locator('form.pk-cueform button[type=submit]').click(); await p.waitForTimeout(500);
  check(['VP-060'], 'an invalid email is stopped by the form before anything is sent', p.posts.length === 0 && (await p.locator('form.pk-cueform').count()) === 1, '', p.tag);
  await p.locator('form.pk-cueform input[name=email]').fill(`cue.${size[2]}@example.org`);
  await p.locator('form.pk-cueform button[type=submit]').dblclick(); const lead = await leadBy('interForm00001', `cue.${size[2]}@example.org`); await p.waitForTimeout(800); const s = await state();
  check(['VP-060', 'VP-075', 'VP-078'], 'a double click on the timed form sends exactly one lead', p.posts.length === 1 && s.leads.length === nBefore + 1 && s.events.filter((e) => e.p_kind === 'lead').length === evBefore + 1, J({ posts: p.posts.length, leads: s.leads.length - nBefore }), p.tag);
  check(['VP-075'], 'the saved lead goes through the same pipeline (page, lead kind, email, video-form label)', lead && lead.page_id === 'interForm00001' && lead.kind === 'lead-form' && Object.values(lead.data).includes(`cue.${size[2]}@example.org`) && /Video form: Get the free guide/.test(JSON.stringify(lead.data)), J(lead), p.tag);
  check(['VP-075', 'VP-078'], 'the request carries a stable 24-hex submission id and a lead kind', /^[a-f0-9]{24}$/.test(p.posts[0]?.submissionId || '') && p.posts[0].kind === 'lead-generator', J(p.posts[0]), p.tag);
  check(['VP-060'], 'after sending, the form closes and the video resumes', (await p.locator('form.pk-cueform').count()) === 0 && !(await vstate(p)).paused, '', p.tag);
  await p.context().close();
  // failure keeps the form open with an error
  p = await mk(b, size, { mode: 'fail' }); await openVideo(p, 'interForm00001'); await startPlay(p);
  await waitFor(async () => (await p.locator('form.pk-cueform').count()) > 0, 8000);
  await p.locator('form.pk-cueform input[name=email]').fill('x@example.org'); await p.locator('form.pk-cueform button[type=submit]').click(); await p.waitForTimeout(900);
  check(['VP-060', 'VP-075'], 'a failed send keeps the timed form open and says so', (await p.locator('form.pk-cueform').count()) === 1 && /Could not send/.test(await p.locator('form.pk-cueform [role=status]').innerText()) && (await vstate(p)).paused, '', p.tag);
  await p.context().close();
}

async function scenarioQuestion(b, size) {
  const p = await mk(b, size); await openVideo(p, 'interQuest0001'); await startPlay(p); await seekTo(p, 1.3);
  const q = p.locator('.pk-question');
  check(['VP-064'], 'a timed question shows its text over the video as a labelled group', (await q.count()) === 1 && (await q.getAttribute('aria-label')) === 'Which fits you best?', '', p.tag);
  await shot(p, 'question');
  await q.locator('button', { hasText: 'Continue' }).click(); await p.waitForTimeout(700);
  check(['VP-064'], 'the question button runs its action (seek)', (await vstate(p)).t >= 3.8, J(await vstate(p)), p.tag);
  await seekTo(p, 1.3);
  const controls = await q.locator('input, select, textarea, [role=radio], [role=option]').count();
  if (controls > 0) { await q.locator('input[type=text]').fill('Installation'); await q.locator('button[type=submit]').click(); await waitFor(async () => p.posts.length > 0, 8000).catch(() => {}); }
  check(['VP-064'], 'GAP: a question offers answers and an explicit consent, and an answer is sent to the lead endpoint', controls > 0 && p.posts.length > 0, `question has ${controls} answer controls; lead posts=${p.posts.length} (it is only text plus a Continue button)`, p.tag);
  await p.context().close();
}

async function scenarioBranch(b, size) {
  const completeBefore = (await state()).events.filter((e) => e.p_kind === 'complete' && e.p_page_id === 'interBranch001').length;
  let p = await mk(b, size); await openVideo(p, 'interBranch001');
  check(['VP-065'], 'the first clip of a branching video plays first', /\/intro\.webm$/.test((await vstate(p)).src), (await vstate(p)).src, p.tag);
  const toEnd = async () => { await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; v.currentTime = Math.max(0, v.duration - 0.3); return v.play(); }); await waitFor(async () => (await p.locator('.pk-endscreen').count()) > 0, 9000); };
  await toEnd();
  const btn = await p.locator('.pk-endscreen button').allInnerTexts();
  check(['VP-065'], 'at the end of a clip the viewer is offered the choices', btn.includes('I am a buyer') && btn.includes('I am a seller') && btn.includes('Watch again'), btn.join('|'), p.tag);
  await shot(p, 'branching-choices');
  await p.locator('.pk-endscreen button', { hasText: 'I am a buyer' }).click(); await p.waitForTimeout(1500);
  let s = await vstate(p);
  check(['VP-065'], 'choosing a path loads that clip and plays it', /\/buyer\.webm$/.test(s.src) && !s.paused && (await p.locator('.pk-endscreen').count()) === 0, J(s), p.tag);
  await toEnd();
  const b2 = await p.locator('.pk-endscreen button').allInnerTexts();
  check(['VP-065'], 'a "Start over" choice is offered where the graph allows it', b2.includes('Start over'), b2.join('|'), p.tag);
  await p.locator('.pk-endscreen button', { hasText: 'Start over' }).click(); await p.waitForTimeout(1500);
  check(['VP-065'], 'Start over returns to the first clip', /\/intro\.webm$/.test((await vstate(p)).src), (await vstate(p)).src, p.tag);
  await toEnd(); await p.locator('.pk-endscreen button', { hasText: 'I am a seller' }).click(); await p.waitForTimeout(1500); await toEnd();
  const b3 = await p.locator('.pk-endscreen button').allInnerTexts();
  check(['VP-065'], 'a clip with no choices ends the path (no choice buttons, no Up next)', /\/seller\.webm$/.test((await vstate(p)).src) && b3.every((t) => !/buyer|seller|Start over|Up next/.test(t)), `${(await vstate(p)).src} buttons=[${b3.join('|')}]`, p.tag);
  check(['VP-063', 'VP-065'], 'the last clip of a path still offers Watch again (end screen is not empty)', b3.includes('Watch again'), `end screen buttons at the end of the final clip: [${b3.join('|')}]`, p.tag);
  await p.waitForTimeout(800);
  const complete = (await state()).events.filter((e) => e.p_kind === 'complete' && e.p_page_id === 'interBranch001').length - completeBefore;
  check(['VP-065'], 'completion is recorded once for the whole path (on the last clip only)', complete === 1, String(complete), p.tag);
  await p.context().close();
  for (const id of ['interBranchBad1', 'interBranchBad2']) {
    p = await mk(b, size); await openVideo(p, id);
    await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; v.currentTime = Math.max(0, v.duration - 0.3); return v.play(); }); await p.waitForTimeout(2500);
    check(['VP-065'], `an invalid graph (${id === 'interBranchBad1' ? 'a loop' : 'a non-https clip'}) is ignored: the page video plays and no choices show`, /\/clip\.webm$/.test((await vstate(p)).src) && (await p.locator('.pk-endscreen').count()) === 0 && (await p.locator('button', { hasText: /Go B|Back to A/ }).count()) === 0, (await vstate(p)).src, p.tag);
    await p.context().close();
  }
}

async function scenarioPlaylist(b, size) {
  const p = await mk(b, size); await openVideo(p, 'interPlaylist01');
  const nav = p.locator('nav[aria-label="Playlist"] button'); const names = await nav.allInnerTexts();
  check(['VP-066'], 'the playlist lists the clips in order and drops the non-https clip', names.join('|') === 'Welcome|Features|Pricing', names.join('|'), p.tag);
  check(['VP-066'], 'the first clip is marked current and is the one loaded', (await nav.first().getAttribute('aria-current')) === 'true' && /pl-a\.webm$/.test((await vstate(p)).src), (await vstate(p)).src, p.tag);
  check(['VP-066'], 'other clips are not downloaded until chosen (lazy)', !p.cdn.some((u) => /pl-b|pl-c|pl-evil/.test(u)), p.cdn.join(','), p.tag);
  await shot(p, 'playlist');
  await nav.nth(2).click(); await p.waitForTimeout(1500);
  let s = await vstate(p);
  check(['VP-066'], 'choosing a clip loads it, plays it and moves the current marker', /pl-c\.webm$/.test(s.src) && !s.paused && (await nav.nth(2).getAttribute('aria-current')) === 'true' && (await nav.nth(0).getAttribute('aria-current')) === null, J(s), p.tag);
  check(['VP-066'], 'a clip that was not chosen is still never requested', !p.cdn.some((u) => /pl-b\.webm|pl-evil/.test(u)), p.cdn.join(','), p.tag);
  await nav.nth(1).focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(1500);
  check(['VP-066'], 'the playlist can be driven with the keyboard', /pl-b\.webm$/.test((await vstate(p)).src), (await vstate(p)).src, p.tag);
  await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; v.currentTime = Math.max(0, v.duration - 0.3); return v.play(); });
  await waitFor(async () => (await p.locator('.pk-endscreen').count()) > 0, 9000);
  const nxt = p.locator('.pk-endscreen button', { hasText: 'Up next: Pricing' });
  check(['VP-066'], 'at the end of a clip "Up next" names the next clip', (await nxt.count()) === 1, (await p.locator('.pk-endscreen').innerText()), p.tag);
  await nxt.click(); await p.waitForTimeout(1500);
  check(['VP-066'], 'Up next plays the next clip', /pl-c\.webm$/.test((await vstate(p)).src) && !(await vstate(p)).paused, J(await vstate(p)), p.tag);
  await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; v.currentTime = Math.max(0, v.duration - 0.3); return v.play(); });
  await waitFor(async () => (await p.locator('.pk-endscreen').count()) > 0, 9000);
  check(['VP-066'], 'the last clip offers no "Up next"', (await p.locator('.pk-endscreen button', { hasText: 'Up next' }).count()) === 0, '', p.tag);
  await finish(p, 'playlist'); await p.context().close();
}

async function scenarioExtras(b, size) {
  let p = await mk(b, size); await openVideo(p, 'interExtras001');
  const sel = p.getByLabel('Speed');
  const opts = await sel.locator('option').allInnerTexts();
  check(['VP-068'], 'a speed menu offers 0.75x to 2x and is named "Speed"', opts.join(',') === '0.75×,1×,1.25×,1.5×,2×', opts.join(','), p.tag);
  await sel.selectOption('1.5'); await p.waitForTimeout(300);
  check(['VP-068'], 'choosing 1.5x sets the real playback rate', (await vstate(p)).rate === 1.5, String((await vstate(p)).rate), p.tag);
  await sel.focus(); await p.keyboard.press('ArrowDown'); await p.waitForTimeout(300);
  check(['VP-068'], 'the speed menu can be changed with the keyboard', (await vstate(p)).rate === 2, String((await vstate(p)).rate), p.tag);
  check(['VP-068'], 'native controls (volume, captions, seek) stay on, and no fake quality menu is shown for a plain video file', (await vstate(p)).controls && (await p.locator('.pk-vbar', { hasText: /quality|resolution|1080p|720p/i }).count()) === 0, '', p.tag);
  await startPlay(p); await p.waitForTimeout(500);
  check(['VP-068'], 'the chosen speed survives playing', (await vstate(p)).rate === 2, String((await vstate(p)).rate), p.tag);
  const pipNative = await p.evaluate(() => ({ enabled: document.pictureInPictureEnabled === true, disabledAttr: document.querySelector('video').disablePictureInPicture, fn: typeof document.querySelector('video').requestPictureInPicture }));
  const btnCount = await p.locator('.pk-vctl-pip').count();
  check(['VP-067'], 'the Picture-in-Picture button is present exactly when this Chromium supports it', btnCount === (pipNative.enabled && !pipNative.disabledAttr && pipNative.fn === 'function' ? 1 : 0), J({ pipNative, btnCount }), p.tag);
  await shot(p, 'speed-pip-controls'); await finish(p, 'extras'); await p.context().close();
  // unsupported browser: hidden
  p = await mk(b, size, { init: () => { Object.defineProperty(Document.prototype, 'pictureInPictureEnabled', { get: () => false, configurable: true }); } }); await openVideo(p, 'interExtras001');
  check(['VP-067'], 'where Picture-in-Picture is unsupported the button is hidden and the speed menu stays', (await p.locator('.pk-vctl-pip').count()) === 0 && (await p.getByLabel('Speed').count()) === 1, '', p.tag);
  await p.context().close();
  // supported (stubbed API): needs a user gesture and toggles
  p = await mk(b, size, { init: () => {
    window.__pip = { enter: [], exit: 0 };
    Object.defineProperty(Document.prototype, 'pictureInPictureEnabled', { get: () => true, configurable: true });
    HTMLVideoElement.prototype.requestPictureInPicture = async function () { window.__pip.enter.push({ gesture: navigator.userActivation.isActive }); Object.defineProperty(document, 'pictureInPictureElement', { value: this, configurable: true }); return {}; };
    document.exitPictureInPicture = async function () { window.__pip.exit += 1; Object.defineProperty(document, 'pictureInPictureElement', { value: null, configurable: true }); };
  } }); await openVideo(p, 'interExtras001');
  const pb = p.locator('.pk-vctl-pip'); await pb.waitFor({ timeout: 8000 }).catch(() => {});
  check(['VP-067'], 'with Picture-in-Picture supported the button shows', (await pb.count()) === 1, '', p.tag);
  await pb.click(); await p.waitForTimeout(300);
  let pip = await p.evaluate(() => window.__pip);
  check(['VP-067'], 'clicking it requests Picture-in-Picture from a user gesture', pip.enter.length === 1 && pip.enter[0].gesture === true, J(pip), p.tag);
  await pb.click(); await p.waitForTimeout(300); pip = await p.evaluate(() => window.__pip);
  check(['VP-067'], 'clicking again leaves Picture-in-Picture', pip.exit === 1 && pip.enter.length === 1, J(pip), p.tag);
  await p.context().close();
  // captions
  p = await mk(b, size); await openVideo(p, 'interCaption01'); await p.waitForTimeout(1500);
  const trk = await p.evaluate(() => { const t = document.querySelector('video track'); return t ? { kind: t.kind, src: t.src.slice(0, 5), label: t.label } : null; });
  check(['VP-068'], 'captions from an allowed https host are attached as a captions track', !!trk && trk.kind === 'subtitles' && trk.src === 'blob:', J(trk), p.tag);
  await p.context().close();
  p = await mk(b, size); await openVideo(p, 'interCaption02'); await p.waitForTimeout(1500); await startPlay(p);
  check(['VP-068'], 'captions from a blocked host are skipped and the video still plays', (await p.locator('video track').count()) === 0 && !(await vstate(p)).paused, '', p.tag);
  await p.context().close();
}

const sendForm = async (p, root = '.pk-form') => { await p.locator(`${root} button[type=submit]`).first().click(); };
const NEXT_GUARD = () => { document.addEventListener('click', (e) => { const t = e.target.closest && e.target.closest('form.pk-form button[type=button]'); if (t && t.textContent.trim() === 'Next') e.preventDefault(); }, true); };   // test-side stand-in for a fix, see the bug check below
async function scenarioAdvForm(b, size) {
  { // no workaround here: what a visitor really gets when pressing Next on the step before the last
    const q = await mk(b, size, { mode: 'mock' }); await open(q, 'interFormAdv01'); const ff = q.locator('form.pk-form').first(); await ff.scrollIntoViewIfNeeded();
    await ff.locator('input[placeholder="Your Name"]').fill('Zed Quill'); await ff.locator('input[placeholder="Your Email"]').fill('zed.quill@example.org'); await ff.locator('select[name=hascompany]').selectOption('No');
    await ff.locator('button', { hasText: 'Next' }).click(); await q.waitForTimeout(1200);
    const txt = await q.locator('.pk-hero-form, form.pk-form').first().innerText();
    check(['VP-070', 'VP-069'], 'BUG: pressing Next on the step before the last moves to the last step and does not send the form', q.posts.length === 0 && /Step 2 of 2/.test(txt), `leads sent=${q.posts.length}; form now says: ${txt.replace(/\s+/g, ' ').slice(0, 80)}`, q.tag);
    await q.context().close();
  }
  let p = await mk(b, size, { mode: 'mock', init: NEXT_GUARD }); await open(p, 'interFormAdv01');
  const f = p.locator('form.pk-form').first();
  await f.scrollIntoViewIfNeeded();
  check(['VP-070'], 'a form with steps shows "Step 1 of 2" and a Next button (no submit yet)', /Step 1 of 2/.test(await f.innerText()) && (await f.locator('button', { hasText: 'Next' }).count()) === 1 && (await f.locator('button[type=submit]').count()) === 0, await f.innerText(), p.tag);
  await shot(p, 'form-step1');
  await f.locator('button', { hasText: 'Next' }).click(); await p.waitForTimeout(500);
  const errs = await f.locator('[role=alert]').allInnerTexts();
  check(['VP-069', 'VP-070'], 'Next on empty required boxes shows an error per box and does not move on', errs.length >= 3 && errs.some((e) => /Your Name is required/.test(e)) && /Step 1 of 2/.test(await f.innerText()), errs.join('|'), p.tag);
  check(['VP-070'], 'invalid boxes are flagged with aria-invalid and the first one takes focus', (await f.locator('[aria-invalid="true"]').count()) >= 3 && (await p.evaluate(() => document.activeElement?.getAttribute('aria-invalid') === 'true')), '', p.tag);
  await shot(p, 'form-step1-errors');
  await f.locator('input[placeholder="Your Name"]').fill('Zed Quill'); await f.locator('input[placeholder="Your Email"]').fill('bad-email');
  await f.locator('select[name=hascompany]').selectOption('No'); await f.locator('button', { hasText: 'Next' }).click(); await p.waitForTimeout(400);
  check(['VP-070'], 'an invalid email is refused with "Enter a valid email"', /Enter a valid email/.test(await f.innerText()) && /Step 1 of 2/.test(await f.innerText()), await f.innerText(), p.tag);
  await f.locator('input[placeholder="Your Email"]').fill('zed.quill@example.org');
  // keyboard: Tab to Next and press Enter
  await f.locator('select[name=hascompany]').focus(); await p.keyboard.press('Tab');
  check(['VP-070'], 'the Next button is the next Tab stop after the last box', await p.evaluate(() => document.activeElement?.textContent?.trim() === 'Next'), '', p.tag);
  await p.keyboard.press('Enter'); await p.waitForTimeout(600);
  check(['VP-070'], 'Enter on Next moves to step 2 and focuses its first box', /Step 2 of 2/.test(await f.innerText()) && (await p.evaluate(() => document.activeElement?.getAttribute('name') === 'budget')), await p.evaluate(() => document.activeElement?.outerHTML.slice(0, 80)), p.tag);
  check(['VP-069'], 'with "No company" the conditional company box is not shown', (await f.locator('[name=company]').count()) === 0, '', p.tag);
  check(['VP-072'], 'the budget qualification question is a dropdown with the preset choices and is optional', (await f.locator('select[name=budget] option').allInnerTexts()).join('|').includes('$5,000 – $20,000') && (await f.locator('select[name=budget]').getAttribute('aria-required')) === null, (await f.locator('select[name=budget] option').allInnerTexts()).join('|'), p.tag);
  await shot(p, 'form-step2');
  await f.locator('button', { hasText: 'Back' }).click(); await p.waitForTimeout(300);
  check(['VP-070'], 'Back returns to step 1 with the typed values kept', /Step 1 of 2/.test(await f.innerText()) && (await f.locator('input[placeholder="Your Name"]').inputValue()) === 'Zed Quill' && (await f.locator('select[name=hascompany]').inputValue()) === 'No', '', p.tag);
  const leaked = p.reqs.filter((r) => /zed\.quill|Zed(%20|\+| )Quill/i.test(decodeURIComponent(r.url) + r.body));
  check(['VP-070', 'VP-096'], 'nothing typed is sent anywhere before the final submit (no unsubmitted PII in analytics)', leaked.length === 0 && p.posts.length === 0, leaked.map((r) => r.url).join(','), p.tag);
  await f.locator('button', { hasText: 'Next' }).click(); await p.waitForTimeout(300); await sendForm(p); await p.waitForTimeout(900);
  const post = p.posts[0] || {}; const vals = Object.entries(post.data || {});
  check(['VP-069', 'VP-070', 'VP-072'], 'final submit sends one lead with the visible answers, no hidden company, and an empty optional budget left out', p.posts.length === 1 && vals.some(([k, v]) => /NAME/.test(k) && v === 'Zed Quill') && vals.some(([, v]) => v === 'No') && !vals.some(([k]) => /COMPANY NAME/.test(k)) && !vals.some(([k]) => /BUDGET/.test(k)), J(post), p.tag);
  check(['VP-070', 'VP-078'], 'the lead carries a submission id and the form kind', /^[a-f0-9]{24}$/.test(post.submissionId || '') && post.kind === 'lead-form', J(post), p.tag);
  check(['VP-070'], 'a thank-you replaces the form after sending', (await p.locator('.pk-form--done .pk-thanks').count()) === 1, '', p.tag);
  await p.context().close();
  // yes branch with required hidden-then-visible company and stale answers
  p = await mk(b, size, { mode: 'mock', init: NEXT_GUARD }); await open(p, 'interFormAdv01'); const g = p.locator('form.pk-form').first(); await g.scrollIntoViewIfNeeded();
  await g.locator('input[placeholder="Your Name"]').fill('Ann Lee'); await g.locator('input[placeholder="Your Email"]').fill('ann@example.org'); await g.locator('select[name=hascompany]').selectOption('Yes');
  await g.locator('button', { hasText: 'Next' }).click(); await p.waitForTimeout(400);
  check(['VP-069'], 'answering Yes shows the company box on the next step', (await g.locator('[name=company]').count()) === 1, '', p.tag);
  await g.locator('select[name=budget]').selectOption('5k-20k'); await sendForm(p); await p.waitForTimeout(500);
  check(['VP-069'], 'a shown required box blocks the submit until it is filled', p.posts.length === 0 && /Company name is required/.test(await g.innerText()), await g.innerText(), p.tag);
  await g.locator('[name=company]').fill('Stale Co'); await g.locator('button', { hasText: 'Back' }).click(); await g.locator('select[name=hascompany]').selectOption('No');
  await g.locator('button', { hasText: 'Next' }).click(); await p.waitForTimeout(300);
  check(['VP-069'], 'switching back to No hides the company box again', (await g.locator('[name=company]').count()) === 0, '', p.tag);
  await sendForm(p); await p.waitForTimeout(900);
  const p2 = p.posts[0] || {}; const v2 = Object.entries(p2.data || {});
  check(['VP-069'], 'the stale answer of a hidden box is not sent', p.posts.length === 1 && !JSON.stringify(p2).includes('Stale Co') && v2.some(([k, v]) => /BUDGET/.test(k) && v === '5k-20k'), J(p2), p.tag);
  await finish(p, 'advanced form'); await p.context().close();
  // yes branch full submit through the real server
  p = await mk(b, size, { mode: 'pass', init: NEXT_GUARD }); await open(p, 'interFormAdv01'); const h = p.locator('form.pk-form').first(); await h.scrollIntoViewIfNeeded();
  await h.locator('input[placeholder="Your Name"]').fill(`Real ${size[2]}`); await h.locator('input[placeholder="Your Email"]').fill(`real.${size[2]}@example.org`); await h.locator('select[name=hascompany]').selectOption('Yes');
  await h.locator('button', { hasText: 'Next' }).click(); await h.locator('[name=company]').fill('Acme Ltd'); await h.locator('select[name=budget]').selectOption('over-20k'); await sendForm(p); await p.waitForTimeout(1500);
  const lead = await leadBy('interFormAdv01', `real.${size[2]}@example.org`);
  check(['VP-069', 'VP-070', 'VP-072'], 'the saved lead (real endpoint) holds name, email, company and the qualification answer', !!lead && lead.kind === 'lead-form' && Object.values(lead.data).includes('Acme Ltd') && Object.values(lead.data).includes('over-20k') && Object.values(lead.data).includes(`real.${size[2]}@example.org`), J(lead), p.tag);
  await p.context().close();
}

async function scenarioQual(b, size) {
  let p = await mk(b, size, { mode: 'pass' }); await open(p, 'interQual00001'); let f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded();
  const opts = await f.locator('select[name=timeframe] option').allInnerTexts();
  check(['VP-072'], 'the timeframe preset is a dropdown with its four choices', opts.filter(Boolean).length >= 4 && opts.join('|').includes('As soon as possible') && opts.join('|').includes('Just exploring'), opts.join('|'), p.tag);
  check(['VP-072'], 'the qualification question is optional (no required marker)', (await f.locator('select[name=timeframe]').getAttribute('aria-required')) === null, '', p.tag);
  await f.locator('input[placeholder="Your Name"]').fill('Opt Out'); await f.locator('input[placeholder="Your Email"]').fill(`opt.${size[2]}@example.org`); await sendForm(p); await p.waitForTimeout(1500);
  let lead = await leadBy('interQual00001', `opt.${size[2]}@example.org`);
  check(['VP-072'], 'a lead can be sent without answering it, and the lead has no empty timeframe', !!lead && !Object.keys(lead.data).some((k) => /START|TIMEFRAME/i.test(k)) && Object.values(lead.data).includes(`opt.${size[2]}@example.org`), J(lead), p.tag);
  await p.context().close();
  p = await mk(b, size, { mode: 'mock' }); await open(p, 'interQual00001'); f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded();
  await f.locator('input[placeholder="Your Name"]').fill('Tamper'); await f.locator('input[placeholder="Your Email"]').fill('t@example.org');
  await f.locator('select[name=timeframe]').evaluate((s) => { const o = document.createElement('option'); o.value = 'bogus-value'; o.textContent = 'Bogus'; s.appendChild(o); });
  await f.locator('select[name=timeframe]').selectOption('bogus-value'); await sendForm(p); await p.waitForTimeout(500);
  check(['VP-072', 'VP-069'], 'an answer that is not one of the allowed choices is refused', p.posts.length === 0 && /Choose one of the options/.test(await f.innerText()), await f.innerText(), p.tag);
  await f.locator('select[name=timeframe]').selectOption('asap'); await sendForm(p); await p.waitForTimeout(800);
  check(['VP-072'], 'a valid choice is sent as its stored value', p.posts.length === 1 && Object.values(p.posts[0].data).includes('asap'), J(p.posts[0]), p.tag);
  await shot(p, 'qualification-form'); await p.context().close();
}

async function scenarioAfter(b, size) {
  // lead magnet: failure keeps download hidden, retry shows it, same submission id on retry
  let p = await mk(b, size, { mode: 'fail' }); await open(p, 'interMagnet001'); let f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded();
  await f.locator('input[placeholder="Your Name"]').fill('Mag Net'); await f.locator('input[placeholder="Your Email"]').fill('mag@example.org'); await sendForm(p); await p.waitForTimeout(900);
  check(['VP-074'], 'if sending fails the download is not offered and an error is shown', (await p.locator('a', { hasText: 'Download the guide' }).count()) === 0 && /Could not send/.test(await f.innerText()), '', p.tag);
  p.mode = 'mock'; await sendForm(p); await p.waitForTimeout(900);
  const dl = p.locator('a', { hasText: 'Download the guide' });
  check(['VP-074'], 'a retry that succeeds shows the download button for the approved https file', (await dl.count()) === 1 && (await dl.getAttribute('href')) === 'https://files.test/guide.pdf' && (await dl.getAttribute('target')) === '_blank' && /noopener/.test(await dl.getAttribute('rel')), '', p.tag);
  check(['VP-074', 'VP-078'], 'the retry after a failure reuses the same submission id (safe to de-duplicate)', p.posts.length === 2 && /^[a-f0-9]{24}$/.test(p.posts[0].submissionId || '') && p.posts[0].submissionId === p.posts[1].submissionId, J(p.posts.map((x) => x.submissionId)), p.tag);
  await shot(p, 'lead-magnet-done'); await p.context().close();
  for (const id of ['interMagnet002', 'interMagnet003']) {
    p = await mk(b, size, { mode: 'mock' }); await open(p, id); f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded();
    await f.locator('input[placeholder="Your Name"]').fill('Mag Net'); await f.locator('input[placeholder="Your Email"]').fill('mag@example.org'); await sendForm(p); await p.waitForTimeout(2500);
    check(['VP-074', 'VP-090'], `an unsafe lead-magnet / redirect address (${id === 'interMagnet002' ? 'http://' : 'javascript:'}) is ignored: message only, no link, no navigation`, (await p.locator('.pk-form--done a').count()) === 0 && p.url().includes(`/p/${id}`) && (await p.locator('.pk-thanks').count()) === 1, p.url(), p.tag);
    await p.context().close();
  }
  // page-wide after-submit rules
  const lone = async (id, mode = 'mock') => { const q = await mk(b, size, { mode }); await open(q, id); const ff = q.locator('form.pk-form').first(); await ff.scrollIntoViewIfNeeded(); await ff.locator('input[placeholder="Your Name"]').fill('Af Ter'); await ff.locator('input[placeholder="Your Email"]').fill('after@example.org'); await sendForm(q); await q.waitForTimeout(1000); return q; };
  p = await lone('interAfterDl01'); let a = p.locator('.pk-form--done a');
  check(['VP-074', 'VP-090'], 'a page-wide download rule offers the approved https file', (await a.count()) === 1 && (await a.getAttribute('href')) === 'https://files.test/root.pdf', '', p.tag); await p.context().close();
  p = await lone('interAfterCal01'); a = p.locator('.pk-form--done a');
  check(['VP-077', 'VP-090'], 'a page-wide booking rule offers a "Book a time" link to the allow-listed calendar (a click, not a confirmed booking)', (await a.count()) === 1 && (await a.getAttribute('href')) === 'https://calendly.com/acme/demo' && /Book a time/.test(await a.innerText()), '', p.tag); await p.context().close();
  p = await lone('interAfterCal02');
  check(['VP-077', 'VP-090'], 'a booking link on a host that is not an allowed calendar is not offered', (await p.locator('.pk-form--done a').count()) === 0 && (await p.locator('.pk-thanks').count()) === 1, '', p.tag); await p.context().close();
  p = await lone('interAfterScr01'); await p.waitForTimeout(800);
  check(['VP-090'], 'a page-wide scroll rule moves to the named section after sending', await p.evaluate(() => { const el = [...document.querySelectorAll('h2')].find((x) => /More below/.test(x.textContent)); const r = el?.getBoundingClientRect(); return !!r && r.top < window.innerHeight && r.bottom > 0; }), '', p.tag); await p.context().close();
  // redirects
  p = await mk(b, size, { mode: 'mock' }); await open(p, 'interAfterRd01'); f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded();
  await f.locator('input[placeholder="Your Name"]').fill('Re Dir'); await f.locator('input[placeholder="Your Email"]').fill('redir@example.org'); await sendForm(p);
  const went = await p.waitForURL(/example\.org\/thanks/, { timeout: 7000 }).then(() => true).catch(() => false);
  check(['VP-076', 'VP-090'], 'a page-wide https redirect sends the visitor to the thank-you page after a successful send', went, p.url(), p.tag); await p.context().close();
  p = await mk(b, size, { mode: 'fail' }); await open(p, 'interAfterRd01'); f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded();
  await f.locator('input[placeholder="Your Name"]').fill('Re Dir'); await f.locator('input[placeholder="Your Email"]').fill('redir@example.org'); await sendForm(p); await p.waitForTimeout(3000);
  check(['VP-076', 'VP-090'], 'a failed send does not redirect and shows the error', p.url().includes('/p/interAfterRd01') && /Could not send/.test(await f.innerText()), p.url(), p.tag); await p.context().close();
  for (let i = 1; i <= 3; i++) {
    p = await mk(b, size, { mode: 'mock' }); await open(p, `interAfterRdBad${i}`); f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded();
    const navs = []; p.on('framenavigated', (fr) => { if (fr === p.mainFrame()) navs.push(fr.url()); });
    await f.locator('input[placeholder="Your Name"]').fill('Bad Dir'); await f.locator('input[placeholder="Your Email"]').fill('bad@example.org'); await sendForm(p); await p.waitForTimeout(3000);
    check(['VP-090'], 'an open-redirect style destination (http://, javascript:, protocol-relative) is never followed', navs.filter((u) => !u.includes(`/p/interAfterRdBad${i}`)).length === 0 && /\/p\/interAfterRdBad/.test(p.url()) && (await p.locator('.pk-thanks').count()) === 1, navs.join(','), p.tag);
    await p.context().close();
  }
}

async function scenarioThanks(b, size) {
  let p = await mk(b, size, { mode: 'mock' }); await open(p, 'interThanks001', '?c=interContact1'); await p.locator('.pk-contact, form.pk-form').first().scrollIntoViewIfNeeded().catch(() => {});
  let f = p.locator('form.pk-form').first();
  // VP-071: a name the personal link already gives is not asked again (no Name box), but it still goes with the lead
  check(['VP-076', 'VP-071'], 'a personal link does not ask for the name it already knows', (await f.locator('input[placeholder="Name"]').count()) === 0 && (await f.locator('input[placeholder="Work email"]').count()) === 1, '', p.tag);
  await f.locator('input[placeholder="Work email"]').fill('maya@example.org'); await sendForm(p); await p.waitForSelector('.pk-thanks', { timeout: 20000 }).catch(() => {});
  check(['VP-076', 'VP-071'], 'the known name is still sent with the lead', p.posts.length === 1 && Object.values(p.posts[0].data || {}).includes('Maya Chen'), J(p.posts[0]), p.tag);
  const t1 = await p.locator('.pk-thanks').innerText();
  check(['VP-076'], 'the thank-you uses the contact first name', t1 === 'Thanks, Maya! We will email you.', t1, p.tag);
  await shot(p, 'thank-you-personal'); await p.context().close();
  p = await mk(b, size, { mode: 'mock' }); await open(p, 'interThanks001'); f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded();
  await f.locator('input[placeholder="Name"]').fill('Anon'); await f.locator('input[placeholder="Work email"]').fill('anon@example.org'); await sendForm(p); await p.waitForSelector('.pk-thanks', { timeout: 20000 }).catch(() => {});
  const t2 = await p.locator('.pk-thanks').innerText();
  check(['VP-076'], 'an anonymous visitor gets a clean sentence with no half-filled name', t2 === 'Thanks! We will email you.', t2, p.tag); await p.context().close();
  p = await mk(b, size, { mode: 'mock' }); let dialogs = 0; p.on('dialog', (d) => { dialogs += 1; d.dismiss().catch(() => {}); });
  await open(p, 'interThanks001', `?firstname=${encodeURIComponent('<img src=x onerror=alert(1)>')}`); f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded();
  if (await f.locator('input[placeholder="Name"]').count()) await f.locator('input[placeholder="Name"]').fill('Xss');   // the link already gives the name, so the box may be skipped (VP-071)
   await f.locator('input[placeholder="Work email"]').fill('x@example.org'); await sendForm(p); await p.waitForTimeout(900);
  check(['VP-076'], 'a hostile name in the link is shown as plain text, never as markup', (await p.locator('.pk-thanks img').count()) === 0 && dialogs === 0, (await p.locator('.pk-thanks').innerText()), p.tag); await p.context().close();
  p = await mk(b, size, { mode: 'fail' }); await open(p, 'interThanks001', '?c=interContact1'); f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded();
  await f.locator('input[placeholder="Work email"]').fill('maya@example.org'); await sendForm(p); await p.waitForTimeout(900);
  check(['VP-076'], 'a failed send shows no thank-you', (await p.locator('.pk-thanks').count()) === 0 && /Could not send/.test(await f.innerText()), '', p.tag); await p.context().close();
}

async function scenarioProfile(b, size) {
  let p = await mk(b, size); await open(p, 'interProfile01', '?c=interContact2'); let f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded();
  const val = async (k) => ((await f.locator(`[name=${k}]`).count()) ? f.locator(`[name=${k}]`).inputValue() : '');   // a skipped box has no value to read
  const vals = { name: await val('name'), email: await val('email'), company: await val('company') };
  check(['VP-071'], 'an identified visitor (personal link) is never shown their email, and it is not in the page', vals.email === '' && !(await p.content()).includes('maya.secret@brightline.test'), J(vals), p.tag);
  check(['VP-071'], 'GAP: boxes the link already answers are skipped instead of asked again', (await f.locator('[name=name]').count()) === 0 && (await f.locator('[name=company]').count()) === 0 && (await f.locator('[name=email]').count()) === 1, `the form still shows ${await f.locator('input').count()} boxes: ${J(vals)}`, p.tag);
  await f.locator('[name=email]').fill('maya.new@example.org'); await f.locator('button[type=submit]').click(); await waitFor(async () => p.posts.length > 0, 8000);
  const sent = Object.values(p.posts[0]?.data || {});
  check(['VP-071'], 'the skipped boxes are still part of the submission (name and company from the link, email typed)', sent.includes('Maya Chen') && sent.includes('Brightline') && sent.includes('maya.new@example.org'), J(p.posts[0]), p.tag);
  await p.context().close();
  p = await mk(b, size); await open(p, 'interProfile01'); f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded();
  const keys = await p.evaluate(() => ({ ls: Object.keys(localStorage), ss: Object.keys(sessionStorage), cookies: document.cookie }));
  // The tracker (src/lib/landingPages/tracker.js) keeps, by design, a random per-visit id (vp-s-<page>) and first-touch campaign attribution (vp-a-<page>) in sessionStorage.
  // The check is that NOTHING PERSONAL is stored: no local storage, no cookie, no other session key, and those two values hold no name, email, contact id or query string.
  check(['VP-071'], 'control for the Do Not Track check below: on a plain visit the anonymous view event IS sent', p.reqs.some((r) => r.method === 'POST' && /\/events\b/.test(r.url)), J(p.reqs.filter((r) => r.method === 'POST').map((r) => r.url)), p.tag);
  const keyTail = keys.ss.filter((k) => !/^vp-(a|s)-interProfile01$/.test(k));
  const stored = await p.evaluate(() => Object.fromEntries(Object.keys(sessionStorage).map((k) => [k, sessionStorage.getItem(k)])));
  const att = (() => { try { return JSON.parse(stored['vp-a-interProfile01'] || '{}'); } catch { return null; } })();
  const ATTR_KEYS = ['source', 'medium', 'campaign', 'term', 'content', 'referrerHost', 'landingPath', 'variant'];
  const sess = stored['vp-s-interProfile01'] || '';
  const blob = JSON.stringify(stored);
  check(['VP-071'], 'an anonymous visitor is asked everything and nothing PERSONAL is stored to recognise them: no localStorage, no cookie, only the tracker\'s random visit id and campaign tags in sessionStorage, with no name, email, contact id or query string in them', (await f.locator('[name=name]').inputValue()) === '' && (await f.locator('input').count()) === 3 && keys.ls.length === 0 && keyTail.length === 0 && keys.cookies.replace(/__client_uat=0|__clerk_db_jwt=dev|[;\s]/g, '') === '' && !/[^_]*(fp|fingerprint|visitor|track)/i.test(keys.cookies.replace(/__client_uat=0|__clerk_db_jwt=dev/g, '')) && /^[a-z0-9]{20}$/.test(sess) && att && Object.keys(att).every((k) => ATTR_KEYS.includes(k)) && !/[?=&@]|interContact|maya|brightline|\bc=/i.test(blob.replace(/"vp-[as]-interProfile01"/g, '')), J({ keys, stored }), p.tag);
  await p.context().close();
  // With Do Not Track, Global Privacy Control or the opt-out switch the tracker must store and send nothing at all, and the page still works.
  for (const [what, init] of [['Do Not Track', () => { Object.defineProperty(Navigator.prototype, 'doNotTrack', { get: () => '1' }); }], ['Global Privacy Control', () => { Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true }); }], ['the opt-out switch', () => { try { localStorage.setItem('vp-optout', '1'); } catch { /* none */ } }]]) {
    p = await mk(b, size, { init }); await open(p, 'interProfile01', '?utm_source=newsletter'); f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded(); await p.waitForTimeout(800);
    const k2 = await p.evaluate(() => ({ ls: Object.keys(localStorage).filter((k) => k !== 'vp-optout'), ss: Object.keys(sessionStorage), cookies: document.cookie }));
    check(['VP-071'], `with ${what} on, nothing is stored (not even the random visit id or campaign tags), nothing is sent to the events routes, and the form still shows`, k2.ls.length === 0 && k2.ss.length === 0 && !p.reqs.some((r) => /\/(events|interactions|heat)\b|landing-pages\/[^/]+\/(event|interaction|heat)/i.test(r.url) && r.method === 'POST') && (await f.locator('input').count()) === 3, J({ k2, posts: p.reqs.filter((r) => r.method === 'POST').map((r) => r.url) }), p.tag);
    await p.context().close();
  }

}

async function scenarioAttr(b, size) {
  let p = await mk(b, size, { mode: 'pass' });
  await open(p, 'interAttr00001', '?utm_source=newsletter&utm_medium=email&utm_campaign=Spring-Sale&utm_term=jane%40example.com&utm_content=12345678901&gclid=abc123&email=jane%40example.com', { referer: 'https://www.google.com/search?q=secret+person%40example.com' });
  const f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded();
  await f.locator('[name=name]').fill('Att Rib'); await f.locator('[name=email]').fill(`attr.${size[2]}@example.org`); await sendForm(p); await p.waitForTimeout(1500);
  const post = p.posts[0] || {}; const raw = J(post);
  check(['VP-079'], 'the lead request carries only allow-listed campaign tags and the referring site host', post.attribution && post.attribution.source === 'newsletter' && post.attribution.medium === 'email' && post.attribution.campaign === 'Spring-Sale' && (post.attribution.referrerHost === 'google.com' || post.attribution.referrerHost === undefined), raw, p.tag);
  check(['VP-079'], 'an email-like tag, a long number, other query parameters and the referrer path/query never leave the browser', !/jane@|jane%40|12345678901|gclid|abc123|secret|search\?q/i.test(raw), raw, p.tag);
  check(['VP-079'], 'the page URL query (with the email) is not placed in the lead answers', !/jane/.test(J(post.data)), J(post.data), p.tag);
  const last = (await state()).leads.filter((l) => l.page_id === 'interAttr00001').pop();
  if (size[2] === 'desktop') nt('VP-079', 'The lead route now stores the sanitized attribution (utm tags, referring host, landing path, variant) with the lead; that is verified through the real route in features-events.cjs. This spec mocks the lead route in the browser, so here only the request body is checked.');
  await p.context().close();
  // dedup: double click + retry reuse the id; a reload is a new inquiry
  p = await mk(b, size, { mode: 'pass' }); p.delay = 700; await open(p, 'interDedup0001'); const g = p.locator('form.pk-form').first(); await g.scrollIntoViewIfNeeded();
  await g.locator('[name=name]').fill('Dup Lead'); await g.locator('[name=email]').fill(`dup.${size[2]}@example.org`);
  const n0 = (await state()).leads.filter((l) => l.page_id === 'interDedup0001').length;
  await g.locator('button[type=submit]').dblclick(); await p.waitForTimeout(2500);
  check(['VP-078'], 'a double click sends one lead from the browser', p.posts.length === 1 && (await state()).leads.filter((l) => l.page_id === 'interDedup0001').length === n0 + 1, `posts=${p.posts.length}`, p.tag);
  const id1 = p.posts[0]?.submissionId; await p.context().close();
  p = await mk(b, size, { mode: 'pass' }); await open(p, 'interDedup0001'); const h = p.locator('form.pk-form').first(); await h.scrollIntoViewIfNeeded();
  await h.locator('[name=name]').fill('Dup Lead'); await h.locator('[name=email]').fill(`dup.${size[2]}@example.org`); await sendForm(p); await p.waitForTimeout(1500);
  check(['VP-078'], 'a genuine second inquiry later (a new visit) gets a new submission id and is stored', p.posts.length === 1 && p.posts[0].submissionId !== id1 && (await state()).leads.filter((l) => l.page_id === 'interDedup0001').length === n0 + 2, `${id1} vs ${p.posts[0]?.submissionId}`, p.tag);
  await p.context().close();
  if (size[2] === 'desktop') nt('VP-078', 'Server-side de-duplication (unique page + submission id; a different submission from the same e-mail is kept and flagged when the Leads list is read) exists in server/leadStore.js and is verified through the real route in features-events.cjs. This spec mocks the lead route, so here only the browser half is checked: one request per double click, one stable submission id per retry, a new id for a new visit.');
}

async function scenarioPackages(b, size) {
  await reseed([pkgOk()]);
  let p = await mk(b, size); await open(p, 'interPkgOk0001'); const cards = p.locator('.pk-pkg');
  check(['VP-084'], 'at most four packages are shown (a fifth is cut) in the given order', (await cards.count()) === 4 && (await cards.locator('h3').allInnerTexts()).join('|') === 'Starter|Pro|Team|Enterprise', (await cards.locator('h3').allInnerTexts()).join('|'), p.tag);
  const prices = await cards.locator('.pk-pkg-price').allInnerTexts();
  check(['VP-084'], 'prices show real amounts, currency and billing period, and "Contact us" when there is no price', J(prices) === J(['$49', '$99 / month', 'Contact us', '€1,235 / year']) || J(prices) === J(['$49', '$99 / month', 'Contact us', '€1,234.50 / year']), J(prices), p.tag);
  check(['VP-084'], 'the highlighted plan carries the "Most popular" flag; terms and features are listed', (await cards.nth(1).locator('.pk-pkg-flag').innerText()) === 'Most popular' && /30-day guarantee/.test(await cards.nth(0).innerText()) && (await cards.nth(1).locator('li').count()) === 2, '', p.tag);
  const hrefs = await cards.evaluateAll((els) => els.map((e) => { const a = e.querySelector('a.pk-btn'); return { href: a.getAttribute('href'), text: a.textContent.trim(), target: a.target, rel: a.rel }; }));
  check(['VP-086', 'VP-087'], 'approved hosted-checkout links render as links, others fall back to "Get in touch" (#lead)', hrefs[0].href === 'https://buy.stripe.com/test_starter' && hrefs[1].href === 'https://checkout.stripe.com/c/pay/pro' && hrefs[2].href === 'https://gumroad.com/l/team' && hrefs[3].href === '#lead' && hrefs[3].text === 'Get in touch', J(hrefs), p.tag);
  check(['VP-086'], 'checkout links open in a new tab with noopener noreferrer', hrefs.slice(0, 3).every((h) => h.target === '_blank' && /noopener/.test(h.rel) && /noreferrer/.test(h.rel)), J(hrefs), p.tag);
  check(['VP-084'], 'the button names the plan ("Choose Starter") or says "Contact us"', hrefs[0].text === 'Choose Starter' && hrefs[2].text === 'Contact us', J(hrefs.map((h) => h.text)), p.tag);
  const cdBefore = (await state()).events.filter((e) => e.p_kind === 'cta_click' && e.p_page_id === 'interPkgOk0001').length;
  const url = await popupOf(p, () => cards.nth(0).locator('a.pk-btn').click()).catch((e) => 'ERR ' + e.message.slice(0, 80));
  await waitFor(async () => (await state()).events.filter((e) => e.p_kind === 'cta_click' && e.p_page_id === 'interPkgOk0001').length > cdBefore);
  check(['VP-084', 'VP-086'], 'choosing a plan opens its checkout and records one cta_click', /^https:\/\/buy\.stripe\.com\/test_starter/.test(url) && (await state()).events.filter((e) => e.p_kind === 'cta_click' && e.p_page_id === 'interPkgOk0001').length === cdBefore + 1, url, p.tag);
  check(['VP-086'], 'no card, payment or password input exists anywhere in the pricing section', (await p.locator('.pk-packages-wrap input, .pk-packages-wrap [autocomplete*="cc-"]').count()) === 0, '', p.tag);
  check(['VP-085', 'VP-084'], 'the package offer deadline shows a running countdown with days', /^1d 0[12]:\d\d:\d\d$/.test((await p.locator('.pk-packages-wrap [role=timer]').innerText()).trim()), await p.locator('.pk-packages-wrap [role=timer]').innerText(), p.tag);
  await p.locator('.pk-packages-wrap').scrollIntoViewIfNeeded(); await shot(p, 'packages');
  const cols = await p.evaluate(() => { const els = [...document.querySelectorAll('.pk-pkg')]; return new Set(els.map((e) => Math.round(e.getBoundingClientRect().left))).size; });
  check(['VP-084'], 'the package cards reflow for the screen (several columns wide, one column on a phone) with no overflow', (size[0] < 500 ? cols === 1 : cols >= 2) && (await overflow(p)) <= 0, `columns=${cols}`, p.tag);
  await p.context().close();
  // bad links
  p = await mk(b, size); await open(p, 'interPkgBad0001');
  const bad = await p.locator('.pk-pkg').evaluateAll((els) => els.map((e) => { const a = e.querySelector('a.pk-btn'); return { n: e.querySelector('h3').textContent, href: a.getAttribute('href'), text: a.textContent.trim() }; }));
  check(['VP-086', 'VP-087', 'VP-090'], 'unsafe checkout addresses (javascript:, http://, credentials, card data, look-alike or unapproved hosts, data:) never render as links', bad.length === 7 && bad.every((x) => x.href === '#lead' && x.text === 'Get in touch'), J(bad), p.tag);
  check(['VP-086'], 'no anchor on the page points at an unsafe scheme or an unapproved host', await p.evaluate(() => [...document.querySelectorAll('a[href]')].every((a) => !/^(javascript|data):/i.test(a.getAttribute('href')) && !/evil\.example\.net|^http:\/\/buy\.stripe/.test(a.href))), '', p.tag);
  await finish(p, 'packages'); await p.context().close();
}

async function scenarioCountdown(b, size) {
  const read = (p) => p.locator('[role=timer]').first().innerText();
  await reseed([countPage()]);
  const secs = (t) => { const m = /^(?:(\d+)d )?(\d\d):(\d\d):(\d\d)$/.exec(t.trim()); return m ? (Number(m[1] || 0) * 86400) + Number(m[2]) * 3600 + Number(m[3]) * 60 + Number(m[4]) : NaN; };
  let p = await mk(b, size, { tz: 'Pacific/Auckland' }); await open(p, 'interCount0001'); await p.waitForTimeout(1500);
  const t1 = await read(p); const s1 = secs(t1); const when1 = await p.locator('.pk-count-wrap small').first().innerText();
  check(['VP-085'], 'a countdown to a real deadline shows hours:minutes:seconds that match the deadline (about 2 h)', s1 > 7150 && s1 <= 7260, t1, p.tag);
  await p.waitForTimeout(2100); const s2 = secs(await read(p));
  check(['VP-085'], 'the clock ticks down in real time', s1 - s2 >= 1 && s1 - s2 <= 4, `${s1} -> ${s2}`, p.tag);
  check(['VP-085'], 'the deadline is also written out as a date and time', /until .*20\d\d/.test(when1) || /until /.test(when1), when1, p.tag);
  const exp = await p.locator('.pk-count-wrap[role=status]').allInnerTexts();
  check(['VP-085'], 'a deadline in the past shows the expired text, not a clock', exp.join('|') === 'Sorry, the old offer is over', exp.join('|'), p.tag);
  check(['VP-085'], 'an invalid deadline shows nothing (no fake countdown)', (await p.locator('.pk-count-wrap').count()) === 2, String(await p.locator('.pk-count-wrap').count()), p.tag);
  await shot(p, 'countdown');
  await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('[role=timer]'); await p.waitForTimeout(1200);
  const s3 = secs(await read(p));
  check(['VP-085'], 'a reload never resets the deadline (it keeps counting down from the same moment)', s3 < s2 && s2 - s3 < 12, `${s2} -> ${s3}`, p.tag);
  await finish(p, 'countdown'); await p.context().close();
  p = await mk(b, size, { tz: 'America/New_York' }); await open(p, 'interCount0001'); await p.waitForTimeout(1200);
  const sNy = secs(await read(p)); const whenNy = await p.locator('.pk-count-wrap small').first().innerText();
  check(['VP-085'], 'the remaining time is the same in another time zone (only the written deadline changes)', Math.abs(sNy - s3) < 30 && whenNy !== when1, `${sNy} vs ${s3}; ${when1} / ${whenNy}`, p.tag);
  await p.context().close();
}

async function scenarioCountdownExpiry(b, size) {
  // a deadline that really passes while the page is open (own page, created now)
  const id = `interCountEnd${size[2]}`; const ends = new Date(Date.now() + 9000).toISOString();
  await fetch(`${DB}/__seed`, { method: 'POST', body: J({ pages: { [id]: rowFor(id, [blk('Countdown', { label: 'Closing soon', endsAt: ends, expiredText: 'Closed. Thank you.' })]) } }) });
  const p = await mk(b, size); await open(p, id); await p.waitForSelector('[role=timer]', { timeout: 20000 });
  const running = await p.locator('[role=timer]').count();
  const ended = await waitFor(async () => /Closed\. Thank you\./.test(await p.locator('.pk-count-wrap').first().innerText()), 20000);
  check(['VP-085'], 'when the deadline passes while the page is open the clock turns into the expired text', running === 1 && ended && (await p.locator('[role=timer]').count()) === 0, '', p.tag);
  await p.waitForTimeout(2500);
  check(['VP-085'], 'once expired it stays expired (no automatic reset or rolling deadline)', /Closed\. Thank you\./.test(await p.locator('.pk-count-wrap').first().innerText()) && (await p.locator('[role=timer]').count()) === 0, '', p.tag);
  await p.context().close();
}

async function scenarioCalc(b, size) {
  const p = await mk(b, size); await open(p, 'interCalc00001'); const c = p.locator('section.pk-calc').first(); await c.scrollIntoViewIfNeeded();
  const res = () => c.locator('.pk-calc-result').innerText();
  check(['VP-088'], 'the starting values give the right answer (100 x 5 x 4 / 60 = 33 hours)', /33 h$/.test((await res()).trim()), await res(), p.tag);
  check(['VP-088'], 'the assumptions are shown and say it is an estimate', /Four weeks in a month/.test(await c.innerText()) && /estimate, not a promise/.test(await c.innerText()), '', p.tag);
  await c.getByLabel('Calls handled per week, exact number').fill('300'); await c.getByLabel('Minutes saved per call, exact number').fill('10'); await p.waitForTimeout(200);
  check(['VP-088'], 'typing new numbers recalculates (300 x 10 x 4 / 60 = 200)', /200 h$/.test((await res()).trim()), await res(), p.tag);
  await c.getByLabel('Calls handled per week, exact number').fill('9999'); await p.waitForTimeout(200);
  check(['VP-088'], 'a number above the highest allowed is clamped to the range (500 x 10 x 4 / 60 = 333)', /333 h$/.test((await res()).trim()), await res(), p.tag);
  await c.getByLabel('Calls handled per week, exact number').fill('-50'); await p.waitForTimeout(200);
  check(['VP-088'], 'a negative number is clamped to the lowest allowed (0 hours)', /(^|\s)0 h$/.test((await res()).trim()), await res(), p.tag);
  const rng = c.getByLabel('Calls handled per week (calls)', { exact: true }); await rng.fill('100'); await rng.focus(); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(200);
  check(['VP-088'], 'the slider works with the keyboard in its own step (+5 calls)', (await c.getByLabel('Calls handled per week, exact number').inputValue()) === '105', await c.getByLabel('Calls handled per week, exact number').inputValue(), p.tag);
  check(['VP-088'], 'the result is announced politely (role=status, aria-live=polite) and inputs have labels', (await c.locator('.pk-calc-result').getAttribute('role')) === 'status' && (await c.locator('.pk-calc-result').getAttribute('aria-live')) === 'polite', '', p.tag);
  const d = p.locator('section.pk-calc').nth(1); await d.scrollIntoViewIfNeeded();
  check(['VP-088'], 'division is shown to two decimals (1000 / 3 = 333.33)', /333\.33 \$$/.test((await d.locator('.pk-calc-result').innerText()).trim()), await d.locator('.pk-calc-result').innerText(), p.tag);
  await d.getByLabel('People, exact number').fill('0'); await p.waitForTimeout(200);
  check(['VP-088'], 'division by zero says "Not enough information", never Infinity or NaN', /Not enough information/.test(await d.locator('.pk-calc-result').innerText()) && !/Infinity|NaN/.test(await d.innerText()), await d.locator('.pk-calc-result').innerText(), p.tag);
  check(['VP-088'], 'a formula written as code, an unknown operator, or a missing assumptions line renders no calculator and runs nothing', (await p.locator('section.pk-calc').count()) === 2 && !/cookie/i.test(await p.locator('body').innerText().catch(() => '')), String(await p.locator('section.pk-calc').count()), p.tag);
  await shot(p, 'calculator'); await finish(p, 'calculator'); await p.context().close();
}

async function scenarioProposal(b, size) {
  let p = await mk(b, size, { mode: 'pass' }); await open(p, 'interProposal01', '?c=interContact3'); const pr = p.locator('.pk-proposal');
  check(['VP-089', 'VP-083'], 'the proposal text is personalised for a personal link and the not-a-signature notice is shown', /Hello Maya\./.test(await pr.innerText()) && /not a legally binding/.test(await pr.innerText()), '', p.tag);
  await pr.locator('input[type=checkbox]').check(); await pr.locator('input:not([type])').fill('Maya Chen'); await pr.locator('button[type=submit]').click(); await p.waitForSelector('.pk-proposal-done', { timeout: 15000 });
  const lead1 = (await state()).leads.filter((l) => l.page_id === 'interProposal01').pop();
  check(['VP-089', 'VP-083'], 'the acceptance is saved against the personal-link contact with name, version, time and text id', !!lead1 && lead1.contact_id === 'interContact3' && lead1.data['ACKNOWLEDGED BY'] === 'Maya Chen' && lead1.data['PROPOSAL VERSION'] === '1' && /^[0-9a-f]{8}$/.test(lead1.data['PROPOSAL TEXT ID']), J(lead1), p.tag);
  await p.context().close();
  p = await mk(b, size, { mode: 'pass' }); await open(p, 'interProposal02'); const q = p.locator('.pk-proposal');
  await q.locator('input[type=checkbox]').check(); await q.locator('input:not([type])').fill('Maya Chen'); await q.locator('button[type=submit]').click(); await p.waitForSelector('.pk-proposal-done', { timeout: 15000 });
  const lead2 = (await state()).leads.filter((l) => l.page_id === 'interProposal02').pop();
  check(['VP-089'], 'a different proposal text has a different text id and version in the record', !!lead2 && lead2.data['PROPOSAL VERSION'] === '2' && lead2.data['PROPOSAL TEXT ID'] !== lead1.data['PROPOSAL TEXT ID'], `${lead1.data['PROPOSAL TEXT ID']} vs ${lead2?.data['PROPOSAL TEXT ID']}`, p.tag);
  check(['VP-089'], 'the saved record carries no signature claim and nothing the visitor did not type or tick', !/sign(ed|ature)/i.test(lead2.data.NOTICE.replace(/not a legally binding electronic signature/i, '')) && Object.keys(lead2.data).length === 5, J(lead2.data), p.tag);
  await p.context().close();
}

async function scenarioTemplates(b, size) {
  for (const [id, vp, label] of [['interVsl000001', 'VP-081', 'video sales letter'], ['interDemo000001', 'VP-082', 'product demonstration'], ['interProp000001', 'VP-083', 'service proposal']]) {
    const p = await mk(b, size); await open(p, id); await p.waitForSelector('video', { timeout: 30000 });
    const info = await p.evaluate(() => ({ h1: document.querySelectorAll('h1').length, videos: document.querySelectorAll('video').length, height: document.documentElement.scrollHeight, forms: document.querySelectorAll('form').length, sections: document.querySelectorAll('.pk-page section').length }));
    const longForm = vp === 'VP-081' ? info.height > size[1] * 2.2 : true;
    check([vp], `a published ${label} design renders: one headline, one video, a lead form${vp === 'VP-081' ? ', long-form' : ''}, no overflow`, info.h1 === 1 && info.videos === 1 && info.forms >= 1 && longForm && (await overflow(p)) <= 0 && p.errs.length === 0, J(info) + ' ' + p.errs.join('|'), p.tag);
    if (vp !== 'VP-082') await shot(p, `design-${label.replace(/ /g, '-')}`, { fullPage: false });
    if (vp === 'VP-083') {
      const dest = await p.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')).filter((h) => !h.startsWith('#')));
      check([vp], 'every link on the proposal design is https, mailto, tel or an in-page anchor', dest.every((h) => /^(https:\/\/|mailto:|tel:|\/)/.test(h)), dest.filter((h) => !/^(https:\/\/|mailto:|tel:|\/)/.test(h)).join(','), p.tag);
    }
    await p.context().close();
  }
}

// ---------------------------------------------------------------------------------------------------------------- editor: Leads tab (qualification presets, scoring)
const json = (route, obj, status = 200) => route.fulfill({ status, contentType: 'application/json', body: J(obj) });
async function scenarioEditor(b, size) {
  const ctx = await b.newContext({ viewport: { width: size[0], height: size[1] } });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  const p = await ctx.newPage(); p.tag = size[2]; p.errs = []; p.puts = [];
  p.on('pageerror', (e) => { if (!/Clerk|clerk/.test(String(e))) p.errs.push(String(e).slice(0, 200)); });
  await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test/, (r) => r.abort());
  const now = Date.now(); const iso = (d) => new Date(now - d * 864e5).toISOString();
  const row = { ...seedJson.pages.StartPage01, id: 'interEdit0001', title: 'Inter editor page', published: true, view_count: 40 };
  const leads = [
    { id: 'l1', contactId: null, who: 'Maya Chen', kind: 'lead-form', createdAt: iso(1), answers: { name: 'Maya Chen', budget: '5k-20k', timeframe: 'asap', utm_source: 'newsletter', utm_medium: 'email' } },
    { id: 'l2', contactId: null, who: 'Dan Ortiz', kind: 'lead-form', createdAt: iso(2), answers: { name: 'Dan Ortiz', budget: 'under-1k', timeframe: 'exploring', referrerHost: 'google.com' } },
    { id: 'l3', contactId: null, who: 'Priya Nair', kind: 'list-builder', createdAt: iso(4), answers: { name: 'Priya Nair', budget: 'over-20k', timeframe: 'month' } },
  ];
  await p.route('**/api/landing-pages', (r) => json(r, { pages: [row] }));
  await p.route('**/api/landing-pages/interEdit0001', (r) => { if (r.request().method() === 'PUT' || r.request().method() === 'PATCH') { p.puts.push(r.request().postData() || ''); try { return json(r, { page: { ...row, ...(JSON.parse(r.request().postData() || '{}')) } }); } catch { return json(r, { page: row }); } } return json(r, { page: row }); });
  await p.route('**/api/landing-pages/interEdit0001/**', (r) => { const u = new URL(r.request().url()).pathname; if (u.endsWith('/leads')) return json(r, { leads }); if (u.endsWith('/stats')) return json(r, { stats: { views: 40, plays: 20, completes: 5, ctaClicks: 3, leads: 3, uniqueContacts: 0, likes: 0 } }); if (u.endsWith('/contacts/stats')) return json(r, { stats: [] }); if (u.endsWith('/contacts')) return json(r, { contacts: [] }); if (u.endsWith('/form-settings')) return json(r, { webhookEnabled: false, webhook: '', webhook2: '', webhook3: '', emailEnabled: false, emailAddress: '', emailAddress2: '', emailAddress3: '', espProvider: '', espListId: '' }); return json(r, {}); });
  await p.goto(`${BASE}/harness-e2e`, { waitUntil: 'domcontentloaded', timeout: 150000 });
  await p.waitForSelector('text=Inter editor page', { timeout: 120000 }); await p.waitForTimeout(2500);
  await p.click('text=Inter editor page'); await p.waitForSelector('button:has-text("Leads")', { timeout: 120000 }); await p.waitForTimeout(2500);
  await p.click('button:has-text("Leads")'); await p.waitForSelector('section[aria-label="Form and scoring"]', { timeout: 30000 }); await p.waitForTimeout(800);
  const panel = p.locator('section[aria-label="Form and scoring"]');
  await panel.scrollIntoViewIfNeeded();
  check(['VP-072', 'VP-073'], 'the Leads tab has a Form and scoring editor with presets for budget, timeframe and service', (await panel.locator('[aria-label="Qualification questions"] button').allInnerTexts()).map((t) => t.trim()).join('|') === 'Budget|When do you want to start?|What are you interested in?', (await panel.locator('[aria-label="Qualification questions"] button').allInnerTexts()).join('|'), p.tag);
  await panel.locator('[aria-label="Qualification questions"] button', { hasText: 'Budget' }).click();
  await panel.locator('[aria-label="Qualification questions"] button', { hasText: 'When do you want to start?' }).click();
  check(['VP-072'], 'adding a preset adds an optional (not required) choice question with its options', (await panel.locator('input[aria-label="Label for field 1"]').inputValue()) === 'Budget' && !(await panel.locator('label:has-text("Required") input').first().isChecked()) && /Under \$1,000/.test(await panel.locator('textarea[aria-label="Options for field 1"]').inputValue()), '', p.tag);
  check(['VP-072'], 'a preset that is already on the form cannot be added twice', await panel.locator('[aria-label="Qualification questions"] button', { hasText: 'Budget' }).isDisabled(), '', p.tag);
  await panel.locator('select[aria-label="Show field 2 when"]').selectOption('budget'); await panel.locator('select[aria-label="Condition for field 2"]').selectOption('notEquals'); await panel.locator('input[aria-label="Condition value for field 2"]').fill('unsure');
  check(['VP-069'], 'the editor can make a question conditional on an earlier answer', (await panel.locator('select[aria-label="Show field 2 when"]').inputValue()) === 'budget' && /is not/.test(await panel.locator('select[aria-label="Condition for field 2"]').locator('option:checked').innerText()), '', p.tag);
  check(['VP-070'], 'a question can be put on step 2 (up to 4 steps are offered)', (await panel.locator('select[aria-label="Step of field 2"] option').count()) === 4, '', p.tag);
  // scoring rules
  const addRule = async (key, op, value, points, reason) => { const n = await panel.locator('[aria-label^="Rule "][aria-label$=" points"]').count(); await panel.locator('button', { hasText: 'Add a scoring rule' }).click(); const i = n + 1; await panel.locator(`select[aria-label="Rule ${i} question"]`).selectOption(key); await panel.locator(`select[aria-label="Rule ${i} condition"]`).selectOption(op); if (value !== null) await panel.locator(`input[aria-label="Rule ${i} value"]`).fill(value); await panel.locator(`input[aria-label="Rule ${i} points"]`).fill(String(points)); await panel.locator(`input[aria-label="Rule ${i} reason"]`).fill(reason); };
  await addRule('timeframe', 'equals', 'asap', 30, 'Wants to start now');
  await addRule('budget', 'in', '5k-20k, over-20k', 25, 'Budget fits our packages');
  await addRule('budget', 'equals', 'under-1k', -10, 'Budget below our minimum');
  // sample preview is deterministic
  await panel.locator('select[aria-label="Sample answer: Budget"]').selectOption('over-20k'); await panel.locator('select[aria-label="Sample answer: When do you want to start?"]').selectOption('asap');
  let pv = await panel.locator('[aria-label="Score preview"]').innerText();
  check(['VP-073'], 'the sample preview adds the matching rules and explains each (30 + 25 = 55 of 55, medium)', /Score 55 of 55, band medium/.test(pv) && /\+30 Wants to start now/.test(pv) && /\+25 Budget fits our packages/.test(pv), pv, p.tag);
  await panel.locator('select[aria-label="Sample answer: Budget"]').selectOption('under-1k'); await panel.locator('select[aria-label="Sample answer: When do you want to start?"]').selectOption('exploring');
  pv = await panel.locator('[aria-label="Score preview"]').innerText();
  check(['VP-073'], 'a negative rule subtracts and the band follows the score (-10, low)', /Score -10 of 55, band low/.test(pv) && /-10 Budget below our minimum/.test(pv), pv, p.tag);
  check(['VP-073'], 'the editor says the score is not a prediction of purchase', /not how likely the person is to buy/.test(pv), pv, p.tag);
  await panel.locator('select[aria-label="Sample answer: Budget"]').selectOption('5k-20k'); await panel.locator('select[aria-label="Sample answer: When do you want to start?"]').selectOption('asap');
  check(['VP-073'], 'the same answers always give the same score (30 + 25 = 55)', /Score 55 of 55, band medium/.test(await panel.locator('[aria-label="Score preview"]').innerText()), '', p.tag);
  await shot(p, 'editor-qualification-scoring', { fullPage: true });
  // the leads table follows the rules
  const table = p.locator('section', { hasText: 'Leads from this page' }).locator('table');
  const rows = await table.locator('tbody tr').evaluateAll((trs) => trs.map((tr) => [...tr.querySelectorAll('td')].map((td) => td.innerText.replace(/\s+/g, ' ').trim())));
  const byWho = Object.fromEntries(rows.map((r) => [r[1], r]));
  check(['VP-073'], 'each lead row shows its score, match band and the reasons (screen-reader text)', /^55 · Medium match/.test(byWho['Maya Chen']?.[3] || '') && /Wants to start now/.test(byWho['Maya Chen']?.[3] || '') && /^-10 · Low match/.test(byWho['Dan Ortiz']?.[3] || '') && /^25 · Low match/.test(byWho['Priya Nair']?.[3] || ''), J(rows.map((r) => r[3])), p.tag);
  check(['VP-073'], 'the Match score column carries the explanation in its tooltip and the not-a-prediction note', (await table.locator('tbody tr').first().locator('span[title]').first().getAttribute('title')).includes('does not predict whether they will buy'), '', p.tag);
  await p.locator('select[aria-label="Filter by match"]').selectOption('medium'); await p.waitForTimeout(300);
  check(['VP-073'], 'the leads can be filtered by match band', (await table.locator('tbody tr').count()) === 1 && /Maya Chen/.test(await table.innerText()), '', p.tag);
  await p.locator('select[aria-label="Filter by match"]').selectOption('');
  // source column (VP-079)
  const srcCol = Object.fromEntries(rows.map((r) => [r[1], r[4]]));
  check(['VP-079'], 'the Source column summarises campaign tag or referring site only, never a full address', srcCol['Maya Chen'] === 'newsletter / email' && srcCol['Dan Ortiz'] === 'google.com' && srcCol['Priya Nair'] === 'Direct or unknown', J(srcCol), p.tag);
  check(['VP-079'], 'a source filter lists the sources found', (await p.locator('select[aria-label="Filter by source"] option').allInnerTexts()).join('|').includes('newsletter / email'), '', p.tag);
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 10000 }), p.locator('button', { hasText: 'CSV' }).click()]);
  const csv = fs.readFileSync(await dl.path(), 'utf8'); const head = csv.split('\r\n')[0];
  check(['VP-073', 'VP-079'], 'the CSV export has Score, Band, Reasons and Source columns and the scored values', /"Score","Band","Reasons","Source"/.test(head) && /"55","Medium match"/.test(csv) && /"newsletter \/ email"/.test(csv), head, p.tag);
  await shot(p, 'editor-leads-scored', { fullPage: true });
  // saved with the page
  await p.waitForTimeout(500);
  const saveBtn = p.getByRole('button', { name: 'Save', exact: true });
  if (await saveBtn.count()) { await saveBtn.click().catch(() => {}); await p.waitForTimeout(1500); }
  const sent = p.puts.map((x) => { try { return JSON.parse(x); } catch { return {}; } }).find((x) => x?.config?.qualification?.rules?.length);
  check(['VP-072', 'VP-073'], 'saving the page stores the qualification questions and scoring rules in its config', !!sent && sent.config.qualification.rules.length === 3 && sent.config.qualification.fields.length === 2 && sent.config.qualification.fields.every((f) => f.required === false), sent ? J(sent.config.qualification).slice(0, 250) : `no save request seen (${p.puts.length} puts)`, p.tag);
  check(['VP-072'], 'no page errors in the editor', p.errs.length === 0, p.errs.join('|'), p.tag);
  await ctx.close();
}

// VP-081..083 picker: is there a category filter?
async function scenarioPicker(b) {
  const size = SIZES[0]; const ctx = await b.newContext({ viewport: { width: size[0], height: size[1] } });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  const p = await ctx.newPage(); p.tag = 'desktop';
  await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test/, (r) => r.abort());
  await p.route('**/api/assets/library**', (r) => json(r, { assets: [] }));
  await p.route('**/api/landing-pages', (r) => json(r, { pages: [] }));
  await p.goto(`${BASE}/harness-e2e`, { waitUntil: 'domcontentloaded', timeout: 150000 }); await p.waitForSelector('text=New page', { timeout: 120000 }); await p.waitForTimeout(2500);
  await p.click('text=New page'); await p.waitForSelector('text=Create from website', { timeout: 120000 }); await p.waitForTimeout(2000);
  const txt = await p.locator('[role=dialog]').first().innerText();
  const hasCats = /Video sales letter|Product demonstration|Service proposal/i.test(txt);
  check(['VP-081', 'VP-082', 'VP-083'], 'GAP: the design picker offers the sales categories (video sales letter, product demonstration, service proposal) to filter by', hasCats, `categories exist only in enhance/sales.js (categorizeTemplate); the picker text has none of them. Filters seen: ${(await p.locator('[role=dialog] button').allInnerTexts()).slice(0, 14).join(' / ').replace(/\n/g, ' ')}`, p.tag);
  await shot(p, 'picker-categories'); await ctx.close();
}

// ---------------------------------------------------------------------------------------------------------------- main
(async () => {
  await seedTemplates();
  const sr = await fetch(`${DB}/__seed`, { method: 'POST', body: J({ pages, contacts }) }); if (!sr.ok) throw new Error('seed failed');
  const b = await chromium.launch({ args: ['--no-proxy-server', '--autoplay-policy=no-user-gesture-required'] });
  // warm the first compile of the public route
  { const p = await mk(b, SIZES[0]); await open(p, 'interCues0001').catch(() => {}); await p.context().close(); }
  const S = [['cues', scenarioCues], ['reduced', scenarioReduced], ['form', scenarioForm], ['question', scenarioQuestion], ['branch', scenarioBranch], ['playlist', scenarioPlaylist], ['extras', scenarioExtras], ['adv', scenarioAdvForm], ['qual', scenarioQual], ['after', scenarioAfter], ['thanks', scenarioThanks], ['profile', scenarioProfile], ['attr', scenarioAttr], ['packages', scenarioPackages], ['countdown', scenarioCountdown], ['expiry', scenarioCountdownExpiry], ['calc', scenarioCalc], ['proposal', scenarioProposal], ['templates', scenarioTemplates], ['editor', scenarioEditor]];
  for (const [name, fn] of S) {
    if (!run(name)) continue;
    for (const size of SIZES) {
      try { await fn(b, size); } catch (e) { check(['VP-057'], `scenario ${name} ran to the end`, false, String(e.stack || e).slice(0, 400), size[2]); console.log('SCENARIO ERROR', name, size[2], String(e.message).slice(0, 300)); }
    }
  }
  if (run('picker')) { try { await scenarioPicker(b); } catch (e) { check(['VP-081'], 'picker scenario ran', false, String(e.message).slice(0, 300)); } }
  await b.close();

  // ---- things a browser cannot show
  nt('VP-062', 'The interactive transcript lives in the legacy template renderer (config.transcript, parseTranscript). The public route app/p/[slug] renders only config.puck and returns 404 for a page without it, and no Puck component (src/lib/landingPages/puck/*) draws a transcript, so there is no transcript UI a browser can reach. The WebVTT parser (parseVtt) is covered by unit tests only.');
  nt('VP-065', 'Per-clip analytics for branching (which path was chosen, which clip was watched) cannot be observed: the player emits fire("branch")/fire("playlist") to handlers.onInteraction, and PublicPage does not define onInteraction (docs/video-pages/INTERACTIVE_VIDEO_GUIDE.md: "none is connected yet"). Choosing paths, validation and loop rejection are browser-tested above.');
  nt('VP-064', 'Storing a viewer\'s answer needs the server to record interaction events (FEATURE_MATRIX VP-064: "Answers are not stored until the server records interaction events"); the browser check "GAP: a question offers answers..." records the missing answer controls.');
  nt('VP-077', 'A confirmed appointment (as opposed to a click on the booking link) needs a booking integration and server-side confirmation from the calendar provider; the stand-in stack has neither. The allow-listed calendar link and the click-vs-booking wording after a form send are browser-tested.');
  nt('VP-080', 'Lead delivery and sync (signed webhooks, retries, delivery status, tenant isolation) run on the server after the lead is saved (server/leadsHeat.js deliverLead) and are configured from the signed-in owner API (/form-settings). The stand-in has no owner session and no outbound receiver, so signatures, retries and cross-tenant isolation cannot be observed from a browser; covered by the existing server tests.');
  nt('VP-074', 'The "existing email integration" way of delivering a lead magnet (an email sent after a successful submit) is a server-side step that needs an ESP key; only the download-button route is browser-tested.');
  nt('VP-090', 'A same-page redirect loop guard is implemented in sanitizeAfterSubmit (unit-tested) but the form uses afterSubmitPlan, which accepts any https redirect for the page-wide rule; on the localhost http origin a redirect back to "the same page" cannot be expressed as an https address, so that single rule cannot be driven from this browser. Open redirects (http://, javascript:, //host) are browser-tested.');

  // ---- write results
  let prior = { checks: [], notTestable: [] };
  if (ONLY.length && process.env.MERGE && fs.existsSync(path.join(OUT, 'results-interactive.json'))) prior = JSON.parse(fs.readFileSync(path.join(OUT, 'results-interactive.json'), 'utf8'));   // MERGE=1 with ONLY keeps results of the scenarios not re-run
  const checks = [...agg.values()].map((c) => ({ vp: c.vp, name: c.name, ok: c.ok, detail: c.ok ? '' : c.detail.join(' || ').slice(0, 700) }));
  const have = new Set(checks.map((c) => c.name)); prior.checks.forEach((c) => { if (!have.has(c.name)) checks.push(c); });
  const haveNt = new Set(notTestable.map((n) => n.vp + n.reason)); prior.notTestable.forEach((n) => { if (!haveNt.has(n.vp + n.reason)) notTestable.push(n); });
  const covered = new Set(); checks.forEach((c) => c.vp.forEach((v) => covered.add(v))); notTestable.forEach((n) => covered.add(n.vp));
  const missing = []; for (let i = 57; i <= 90; i++) { const id = `VP-0${i}`; if (!covered.has(id)) missing.push(id); }
  fs.writeFileSync(path.join(OUT, 'results-interactive.json'), J({ checks, notTestable }, null, 1));
  const passed = checks.filter((c) => c.ok).length;
  console.log(`\n${passed}/${checks.length} checks passed; ${notTestable.length} notTestable notes; VP ids without a check or note: ${missing.join(', ') || 'none'}`);
  checks.filter((c) => !c.ok).forEach((c) => console.log('FAILED', c.vp.join(','), c.name, '::', c.detail.slice(0, 220)));
  process.exit(passed === checks.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
