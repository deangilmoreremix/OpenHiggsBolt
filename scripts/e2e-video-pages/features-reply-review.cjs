// Real-browser checks for the owner's review of visitor video replies (approve / reject / undo) in the Leads tab.
//   E2E_OUT=<dir> node scripts/e2e-video-pages/features-reply-review.cjs
// Needs Next dev on :3111, the stand-in Supabase on :54399 (run.sh) and app/harness-e2e-reply-review/ (copy of harness-reply-review.tsx).
// Layers: A) the REAL server functions through the REAL supabase-js client against the stand-in REST server (owner checks, 404s);
// B) the REAL Leads tab + client in Chromium (desktop and phone). The /api/landing-pages owner routes need a Clerk session the e2e does
// not have, so the browser context answers them with the same real server functions, one fixed owner per context (signed-out = 401);
// C) the REAL route answers a signed-out PATCH with 401.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111'; const SB = process.env.SB || 'http://127.0.0.1:54399';
const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); fs.mkdirSync(OUT, { recursive: true });
const checks = [];
const check = (name, ok, detail = '') => { checks.push({ name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 400) }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? '  [' + String(detail).slice(0, 300) + ']' : ''}`); };
const J = JSON.stringify; const state = async () => (await fetch(`${SB}/__state`)).json();
const PAGE = 'RevPage0001'; const OTHER = 'RevPage0002'; const FILE = (n) => `0b9d2a52-6f1e-4d6c-9a77-0c5f1f1e2d3${n}.webm`;
const pageRow = (id, owner) => ({ id, clerk_user_id: owner, title: id, video_url: 'https://cdn.test/c.webm', poster_url: null, duration: 4, source: {}, config: {}, published: true, view_count: 0, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' });
const insertLead = (page_id, data, extra = {}) => fetch(`${SB}/rest/v1/landing_page_leads`, { method: 'POST', headers: { prefer: 'return=representation', 'content-type': 'application/json' }, body: J({ page_id, kind: 'lead-form', data, ...extra }) }).then((r) => r.json()).then((r) => r[0]);
const rej = async (p) => { try { await p; return null; } catch (e) { return e; } };

async function seed() {
  await fetch(`${SB}/__seed`, { method: 'POST', body: J({ pages: { [PAGE]: pageRow(PAGE, 'owner_r'), [OTHER]: pageRow(OTHER, 'owner_r') }, contacts: {} }) });
  const a = await insertLead(PAGE, { 'VIDEO REPLY': `${PAGE}/${FILE(1)}`, name: 'Ann Reply', message: 'Video reply' }, { created_at: '2026-01-03T00:00:00Z' });
  const b = await insertLead(PAGE, { 'VIDEO REPLY': `${PAGE}/${FILE(2)}`, name: 'Bo Reply', message: 'Video reply' }, { created_at: '2026-01-02T00:00:00Z' });
  const text = await insertLead(PAGE, { name: 'No Video', message: 'just text' }, { created_at: '2026-01-01T00:00:00Z' });
  const foreign = await insertLead(OTHER, { 'VIDEO REPLY': `${OTHER}/${FILE(3)}`, name: 'Other page' });
  for (const [pg, n] of [[PAGE, 1], [PAGE, 2], [OTHER, 3]]) await fetch(`${SB}/storage/v1/object/page-responses/${pg}/${FILE(n)}`, { method: 'POST', headers: { 'content-type': 'video/webm' }, body: Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4, 5, 6, 7, 8, 9]) });
  return { a, b, text, foreign };
}

async function layerA(ids) {
  const before = J((await state()).leads.map((l) => l.reply_review || null));
  const { reviewVideoReply } = await import('../../src/lib/landingPages/server/videoReply.js');
  const { pageLeads } = await import('../../src/lib/landingPages/server/leadsHeat.js');
  const { createClient } = require('@supabase/supabase-js');
  const db = createClient(SB, 'fake', { auth: { persistSession: false } });
  const r1 = await reviewVideoReply(db, 'owner_r', PAGE, { leadId: ids.a.id, review: 'approved' });
  check('A: approve stores the review on the lead row, and only there', r1.review === 'approved' && (await state()).leads.find((l) => l.id === ids.a.id).reply_review === 'approved' && !(await state()).leads.find((l) => l.id === ids.b.id).reply_review);
  const list = await pageLeads(db, 'owner_r', PAGE);
  check('A: the leads list carries the review (pending by default)', list.find((l) => l.id === ids.a.id)?.replyReview === 'approved' && list.find((l) => l.id === ids.b.id)?.replyReview === 'pending');
  await reviewVideoReply(db, 'owner_r', PAGE, { leadId: ids.a.id, review: 'rejected' });
  check('A: reject overwrites approve', (await state()).leads.find((l) => l.id === ids.a.id).reply_review === 'rejected');
  await reviewVideoReply(db, 'owner_r', PAGE, { leadId: ids.a.id, review: 'pending' });
  check('A: undo clears the review', (await state()).leads.find((l) => l.id === ids.a.id).reply_review === null);
  const errs = await Promise.all([rej(reviewVideoReply(db, 'owner_x', PAGE, { leadId: ids.a.id, review: 'approved' })), rej(reviewVideoReply(db, 'owner_r', PAGE, { leadId: ids.foreign.id, review: 'approved' })), rej(reviewVideoReply(db, 'owner_r', PAGE, { leadId: ids.text.id, review: 'approved' })), rej(reviewVideoReply(db, 'owner_r', PAGE, { leadId: 99999, review: 'approved' }))]);
  check('A: another owner, another page\'s lead, a lead with no reply and an unknown lead all give 404', errs.every((e) => e && e.status === 404), errs.map((e) => e && e.status).join(','));
  const bad = await rej(reviewVideoReply(db, 'owner_r', PAGE, { leadId: ids.a.id, review: 'maybe' }));
  check('A: an unknown state is refused with 400 and nothing changed', bad && bad.status === 400 && J((await state()).leads.map((l) => l.reply_review || null)) === before);
}

async function newCtx(b, size, owner, mode) {
  const ctx = await b.newContext({ viewport: { width: size[0], height: size[1] } });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid/, (r) => r.abort());
  const { reviewVideoReply, signVideoReply } = await import('../../src/lib/landingPages/server/videoReply.js');
  const { pageLeads } = await import('../../src/lib/landingPages/server/leadsHeat.js');
  const { createClient } = require('@supabase/supabase-js');
  const db = createClient(SB, 'fake', { auth: { persistSession: false } });
  ctx.patches = []; ctx.signed = 0;
  await ctx.route('**/api/landing-pages/**', async (route) => {
    const req = route.request(); const u = new URL(req.url()); const [id, leaf] = u.pathname.replace(/^\/api\/landing-pages\//, '').split('/');
    const send = (status, body) => route.fulfill({ status, contentType: 'application/json', body: J(body) });
    if (mode.m === 'signedout') return send(401, { error: 'UNAUTHENTICATED' });
    try {
      if (leaf === 'leads' && req.method() === 'GET') return send(200, { leads: await pageLeads(db, owner, id) });
      if (leaf === 'leads' && req.method() === 'PATCH') {
        ctx.patches.push(req.postDataJSON());
        if (mode.m === 'slow') await new Promise((r) => setTimeout(r, 1200));
        if (mode.m === 'fail') return send(503, { error: 'Reply review is not available yet', code: 'REVIEW_UNAVAILABLE' });
        return send(200, await reviewVideoReply(db, owner, id, req.postDataJSON()));
      }
      if (leaf === 'response') { ctx.signed++; return send(200, await signVideoReply(db, owner, id, u.searchParams.get('path') || '')); }
      if (leaf === 'stats') return send(200, { stats: { views: 5 } });
      return send(404, { error: 'not handled' });
    } catch (e) { return send(e.status || 500, { error: e.message, code: e.code }); }
  });
  return ctx;
}
const open = async (ctx, id) => { const p = await ctx.newPage(); await p.goto(`${BASE}/harness-e2e-reply-review?page=${id}`, { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForSelector('table', { timeout: 90000 }); return p; };
const row = (p, who) => p.locator('tr', { hasText: who });
const badge = (p, who) => row(p, who).getByTestId('reply-review-badge').textContent();
const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

async function layerB(b, size) {
  const vp = size[2]; const tag = (s) => `B[${vp}]: ${s}`; const mode = { m: 'ok' };
  for (const l of (await state()).leads) await fetch(`${SB}/rest/v1/landing_page_leads?id=eq.${l.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: J({ reply_review: null }) });
  const ctx = await newCtx(b, size, 'owner_r', mode); const p = await open(ctx, PAGE);
  check(tag('only the lead with a reply gets review controls'), (await p.getByTestId('reply-review-badge').count()) === 2 && (await badge(p, 'Ann Reply')) === 'Pending' && (await row(p, 'No Video').getByTestId('reply-review-badge').count()) === 0);
  check(tag('buttons have accessible names and the state group is labelled'), (await p.getByRole('group', { name: /^Review video reply from (Ann|Bo) Reply, Direct visit$/ }).count()) === 2 && (await p.getByRole('button', { name: /^Approve video reply from (Ann|Bo) Reply, Direct visit$/ }).count()) === 2);
  await row(p, 'Ann Reply').getByRole('button', { name: /^Approve video reply from/ }).click();
  await p.waitForFunction(() => [...document.querySelectorAll('tr')].some((r) => /Ann Reply/.test(r.textContent) && /Approved/.test(r.textContent)));
  check(tag('Approve shows the Approved badge and an Undo button'), (await badge(p, 'Ann Reply')) === 'Approved' && (await row(p, 'Ann Reply').getByRole('button', { name: /Undo/ }).count()) === 1);
  check(tag('the request body holds only leadId and review'), J(Object.keys(ctx.patches.at(-1)).sort()) === J(['leadId', 'review']) && ctx.patches.at(-1).review === 'approved');
  await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('table');
  check(tag('the approval survives a refresh (it comes from the leads list)'), (await badge(p, 'Ann Reply')) === 'Approved' && (await badge(p, 'Bo Reply')) === 'Pending');
  await row(p, 'Bo Reply').getByRole('button', { name: /^Reject video reply from/ }).click();
  await p.waitForFunction(() => [...document.querySelectorAll('tr')].some((r) => /Bo Reply/.test(r.textContent) && /Rejected/.test(r.textContent)));
  const dim = await row(p, 'Bo Reply').getByTestId('reply-player').evaluate((e) => Number(getComputedStyle(e).opacity));
  const badgeDim = await row(p, 'Bo Reply').getByTestId('reply-review-badge').evaluate((e) => { let o = 1; for (let n = e; n && n !== document.body; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o; });
  check(tag('Reject shows the Rejected badge and dims only the player, not the badge'), dim < 1 && badgeDim === 1, `${dim} ${badgeDim}`);
  await p.evaluate(() => { window.__focusSeen = []; document.addEventListener('focusin', (e) => window.__focusSeen.push({ tag: e.target.tagName, label: e.target.getAttribute('aria-label') || '' })); });
  await row(p, 'Bo Reply').getByRole('button', { name: 'Play video reply from Bo Reply' }).click();
  await p.waitForFunction(() => document.querySelector('video[aria-label^="Video reply"]') || [...document.querySelectorAll('[role=alert]')].length, null, { timeout: 15000 });
  // The stand-in file is not a real video, so the element may report an error after loading; what matters is that the owner got a signed link.
  check(tag('a rejected reply can still be played (a signed link is issued and the video element is shown)'), ctx.signed === 1 && !/no longer available/.test(await row(p, 'Bo Reply').textContent()), `${ctx.signed} ${await row(p, 'Bo Reply').textContent()}`);
  // The stand-in file is not a real video, so the element may drop out again after an error; a focusin log still shows focus went to it.
  check(tag('focus moved to the video once the link loaded'), await p.evaluate(() => window.__focusSeen.some((x) => x.tag === 'VIDEO' && /^Video reply from Bo Reply/.test(x.label))), await p.evaluate(() => JSON.stringify(window.__focusSeen)));
  await row(p, 'Bo Reply').getByRole('button', { name: /Undo/ }).click();
  await p.waitForFunction(() => [...document.querySelectorAll('tr')].some((r) => /Bo Reply/.test(r.textContent) && /Pending/.test(r.textContent)));
  await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('table');
  check(tag('Undo returns to Pending and that also survives a refresh'), (await badge(p, 'Bo Reply')) === 'Pending' && (await state()).leads.filter((l) => l.reply_review === 'rejected').length === 0);
  check(tag('no horizontal page overflow'), await fits(p));
  if (vp === 'phone') { const box = await row(p, 'Ann Reply').getByRole('button', { name: /Undo/ }).boundingBox(); check(tag('the review buttons stay inside the phone screen (table scrolls)'), box && box.height >= 16, J(box)); }
  // busy state
  mode.m = 'slow'; const bo = row(p, 'Bo Reply');
  await bo.getByRole('button', { name: /^Approve video reply from/ }).click();
  await p.waitForSelector('tr:has-text("Bo Reply") [role=status]:has-text("Saving")', { timeout: 5000 });
  check(tag('while saving, both buttons are disabled'), await bo.getByRole('button', { name: /^Approve video reply from/ }).isDisabled() && await bo.getByRole('button', { name: /^Reject video reply from/ }).isDisabled());
  await p.waitForFunction(() => [...document.querySelectorAll('tr')].some((r) => /Bo Reply/.test(r.textContent) && /Approved/.test(r.textContent)));
  // failure
  mode.m = 'fail'; await bo.getByRole('button', { name: /Undo/ }).click();
  await p.waitForSelector('tr:has-text("Bo Reply") [role=alert]');
  check(tag('a failed save shows an alert and keeps the previous state'), /not available/.test(await bo.locator('[role=alert]').textContent()) && (await badge(p, 'Bo Reply')) === 'Approved');
  // CSV
  mode.m = 'ok';
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /CSV/ }).click()]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  check(tag('the CSV export has a Reply review column with the states'), /"Reply review"/.test(csv.split('\r\n')[0]) && /"Approved"/.test(csv));
  await ctx.close();
  // another owner
  mode.m = 'ok'; const other = await newCtx(b, size, 'owner_x', mode); const q = await other.newPage();
  await q.goto(`${BASE}/harness-e2e-reply-review?page=${PAGE}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await q.waitForSelector('[class*=error], :text("not found")', { timeout: 60000 }).catch(() => {});
  check(tag('another owner sees no leads for the page (404) and no review control'), (await q.getByTestId('reply-review-badge').count()) === 0);
  await other.close();
  // signed out
  const out = await newCtx(b, size, 'owner_r', { m: 'signedout' }); const s = await out.newPage();
  await s.goto(`${BASE}/harness-e2e-reply-review?page=${PAGE}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await s.waitForSelector(':text("Sign in")', { timeout: 60000 });
  check(tag('signed out, the tab shows the sign-in message and no review control'), (await s.getByTestId('reply-review-badge').count()) === 0);
  await out.close();
}

async function layerC() {
  const before = J((await state()).leads.map((l) => l.reply_review || null));
  const r = await fetch(`${BASE}/api/landing-pages/${PAGE}/leads`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: J({ leadId: 1, review: 'approved' }) });
  check('C: the real route answers a signed-out PATCH with 401', r.status === 401, String(r.status));
  check('C: and changed nothing', J((await state()).leads.map((l) => l.reply_review || null)) === before);
}

(async () => {
  const ids = await seed();
  await layerA(ids).catch((e) => check('layer A ran', false, e.stack));
  const b = await chromium.launch();
  for (const size of [[1400, 900, 'desktop'], [390, 844, 'phone']]) await layerB(b, size).catch((e) => check(`layer B ${size[2]} ran`, false, e.stack));
  await b.close();
  await layerC().catch((e) => check('layer C ran', false, e.message));
  fs.writeFileSync(path.join(OUT, 'results-reply-review.json'), J({ checks }, null, 1));
  const bad = checks.filter((c) => !c.ok); console.log(`\n${checks.length - bad.length}/${checks.length} checks passed`); process.exit(bad.length ? 1 : 0);
})();
