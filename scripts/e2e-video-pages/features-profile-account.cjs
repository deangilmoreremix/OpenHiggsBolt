// Real-browser checks for VP-012 (Shared Business Profiles): a saved client follows the owner to another device through the account copy.
//   E2E_OUT=<dir> PGHOST=<socket dir> PGPORT=<port> PGUSER=postgres node scripts/e2e-video-pages/features-profile-account.cjs
// Needs: Next dev on :3111 (run.sh), app/harness-e2e-profile-account/ (a copy of harness-profile-account.tsx) and a local Postgres 16 with psql.
// STAND-INS, NOT PRODUCTION:
//  - the REAL SaveToClients / SavedProfileOffer / profileServerSync / businessProfilesApi / savedProfileStore run in Chromium (fixed owner id: the sessions are signed out);
//  - /api/personalization/business-profiles is answered in the browser context with the REAL request validator (src/server/finderContinuity/validate.ts, bundled with esbuild)
//    and the REAL migration's RPCs (20261210000100_personalization_business_profiles.sql) on a THROWAWAY local Postgres, run as the service_role role. No Supabase project, no Clerk.
// Two fresh browser contexts stand in for two devices (separate localStorage). Exits non-zero on any failure.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const { execFileSync } = require('node:child_process'); const os = require('node:os');
const BASE = process.env.BASE || 'http://localhost:3111';
const OUT = process.env.E2E_OUT || os.tmpdir(); fs.mkdirSync(OUT, { recursive: true });
const ROOT = path.join(__dirname, '../..');
const checks = [];
const check = (name, ok, detail = '') => { checks.push({ name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 500) }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? '  [' + String(detail).slice(0, 300) + ']' : ''}`); };

// ------------------------------------------------------------------ throwaway database with the real migration
const DB = `svpa_${process.pid}`;
const sh = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
sh('createdb', [DB]);
sh('psql', ['-q', '-v', 'ON_ERROR_STOP=1', '-d', DB, '-f', path.join(ROOT, 'supabase/tests/00_shim_local_postgres.sql')]);
sh('psql', ['-q', '-v', 'ON_ERROR_STOP=1', '-d', DB, '-f', path.join(ROOT, 'supabase/migrations/20261210000100_personalization_business_profiles.sql')]);
const esb = require('esbuild'); const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vpa-'));
esb.buildSync({ entryPoints: [path.join(ROOT, 'src/server/finderContinuity/validate.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: path.join(tmp, 'validate.cjs'), logLevel: 'error' });
const V = require(path.join(tmp, 'validate.cjs'));
const lit = (v) => (v === null || v === undefined ? 'null' : `$vp$${typeof v === 'object' ? JSON.stringify(v) : String(v)}$vp$`);
const asService = (q) => sh('psql', ['-X', '-A', '-t', '-q', '-v', 'ON_ERROR_STOP=1', '-d', DB, '-c', `set role service_role; ${q}`]).trim();
const rowsOf = (owner) => JSON.parse(asService(`select coalesce(json_agg(to_jsonb(r)), '[]'::json) from public.personalization_business_profiles_list(${lit(owner)}) r`));
const tagOf = (u) => crypto.createHash('sha256').update(`pz-owner:${u}`).digest('hex').slice(0, 24);

async function newDevice(b, owner, mode, size = { width: 1100, height: 1300 }) {
  const ctx = await b.newContext({ viewport: size });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  ctx.calls = { GET: 0, POST: 0, DELETE: 0 };
  await ctx.route('**/api/personalization/business-profiles**', async (route) => {
    const req = route.request(); const u = new URL(req.url());
    if (mode.m === 'offline') return route.abort('failed');
    if (mode.m === 'table') return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'not set up' }) });
    ctx.calls[req.method()] = (ctx.calls[req.method()] || 0) + 1;
    const send = (status, obj) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) });
    try {
      if (req.method() === 'GET') return send(200, { ok: true, owner: tagOf(owner), profiles: rowsOf(owner).map(V.businessProfileFromRow) });
      if (req.method() === 'POST') {
        const v = V.validateBusinessProfile(JSON.parse(req.postData() || '{}'));
        if (!v.ok) return send(400, { error: v.error });
        const x = v.value;
        asService(`select public.personalization_business_profiles_upsert(${lit(owner)}, ${lit(x.clientId)}, ${lit(x.host)}, ${lit(x.client)}::jsonb, ${lit(x.savedProfile)}::jsonb, 1, ${lit(x.clientUpdatedAt)}::timestamptz)`);
        return send(200, { ok: true });
      }
      if (req.method() === 'DELETE') { const ok = asService(`select public.personalization_business_profiles_delete(${lit(owner)}, ${lit(u.searchParams.get('clientId'))})`) === 't'; return send(ok ? 200 : 404, { ok }); }
      return send(405, {});
    } catch (e) { return send(500, { error: String(e.message).slice(0, 200) }); }
  });
  return ctx;
}
async function open(ctx, owner, site = 'https://bella-pizza.example') {
  const p = await ctx.newPage(); p.errs = [];
  p.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) p.errs.push(String(e).slice(0, 200)); });
  await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid/, (r) => r.abort());
  await p.goto(`${BASE}/harness-e2e-profile-account?owner=${owner}&site=${encodeURIComponent(site)}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForFunction(() => window.__paready === true, null, { timeout: 90000 });
  return p;
}
const offerText = (p) => p.locator('[data-use-saved-profile]').innerText().catch(() => '');

(async () => {
  const b = await chromium.launch({ args: ['--no-proxy-server'] });
  const mode = { m: 'ok' };
  try {
    // 1. device 1 saves a reviewed profile
    const d1 = await newDevice(b, 'owner_a', mode); const p1 = await open(d1, 'owner_a');
    await p1.evaluate(() => window.__pa.make('https://bella-pizza.example', 'Bella Pizza'));
    await p1.waitForSelector('[data-save-to-clients]');
    await p1.click('button:has-text("Save to my clients")');
    await p1.waitForSelector('[data-account-copy]', { timeout: 10000 }).catch(() => {});
    check('device 1: "Save to my clients" saves the client and says it is also saved to the account', /Saved to your clients/.test(await p1.locator('[data-save-message]').innerText()) && (await p1.locator('[data-account-copy]').getAttribute('data-account-copy')) === 'saved');
    const rows = rowsOf('owner_a');
    check('the account copy (real RPCs, local Postgres) holds one business for owner_a with the approved name and the Video Pages marker', rows.length === 1 && rows[0].client.businessName === 'Bella Pizza' && rows[0].host === 'bella-pizza.example' && rows[0].saved_profile.origin === 'video-pages', JSON.stringify(rows).slice(0, 300));
    check('the account copy stores no browser-side owner id and nothing the owner did not approve (no product list)', !/ownerId|user_|owner_a/.test(JSON.stringify(rows[0].saved_profile)) && !/Margherita/.test(JSON.stringify(rows[0].saved_profile.profile)), JSON.stringify(rows[0].saved_profile).slice(0, 300));
    await p1.screenshot({ path: path.join(OUT, 'profile-account-device1.png') }).catch(() => {});

    // 2. device 2 (fresh storage) is offered it, without the "device only" label
    const d2 = await newDevice(b, 'owner_a', mode); const p2 = await open(d2, 'owner_a');
    await p2.waitForSelector('[data-use-saved-profile]', { timeout: 10000 }).catch(() => {});
    const t2 = await offerText(p2);
    check('device 2 (empty browser storage): "Bella Pizza is already saved in your clients" is offered from the account', /Bella Pizza is already saved in your clients/.test(t2), t2);
    check('device 2: it is the account\'s own copy, so no "Saved on this device (not synced)" label and no claim button', !/not synced/.test(t2) && (await p2.locator('[data-claim-saved-profile]').count()) === 0, t2);
    check('device 2: the account read finished as synced', (await p2.locator('[data-use-saved-profile]').getAttribute('data-account-sync')) === 'synced');
    await p2.click('button:has-text("Use saved profile")');
    check('device 2: using it hands over a profile to review (nothing approved yet, no website read)', /Check it and approve/.test(await p2.locator('[data-used]').innerText()) && d2.calls.POST === 0);
    await p2.screenshot({ path: path.join(OUT, 'profile-account-device2.png') }).catch(() => {});

    // 3. another owner
    const db_ = await newDevice(b, 'owner_b', mode); const pb = await open(db_, 'owner_b');
    await pb.waitForTimeout(1500);
    check('another signed-in owner is offered none of owner A\'s business, even for the same website', (await pb.locator('[data-use-saved-profile]').count()) === 0);
    await pb.evaluate(() => window.__pa.make('https://bella-pizza.example', 'B Pizza')); await pb.waitForSelector('[data-save-to-clients]');
    await pb.click('button:has-text("Save to my clients")'); await pb.waitForSelector('[data-account-copy]', { timeout: 10000 }).catch(() => {});
    check('owner B\'s own save is a separate record; owner A\'s copy is unchanged', rowsOf('owner_b').length === 1 && rowsOf('owner_b')[0].client.businessName === 'B Pizza' && rowsOf('owner_a').length === 1 && rowsOf('owner_a')[0].client.businessName === 'Bella Pizza');
    await db_.close();

    // 4. device-only profile: labelled, claimable, then on the account
    const d3 = await newDevice(b, 'owner_a', mode); const p3 = await open(d3, 'owner_a', 'https://local-shop.example');
    await p3.evaluate(() => {
      const c = { id: 'client-local-1', audience: 'me', name: 'Local Shop', businessName: 'Local Shop', industry: '', location: '', productService: '', offer: '', ctaHeadline: '', callToAction: '', phone: '', website: 'https://local-shop.example', brandDescription: '', createdAt: '2026-06-01T00:00:00.000Z', updatedAt: '2026-06-01T00:00:00.000Z',
        savedProfile: { schemaVersion: 1, savedAt: '2026-06-01T00:00:00.000Z', depth: 'deep', host: 'local-shop.example', profile: { name: 'Local Shop' } } };
      localStorage.setItem('smartvideo_clients', JSON.stringify({ [c.id]: c }));
    });
    await p3.reload({ waitUntil: 'domcontentloaded' }); await p3.waitForFunction(() => window.__paready === true);
    await p3.waitForSelector('[data-claim-saved-profile]', { timeout: 10000 }).catch(() => {});
    check('a profile that exists only on this device keeps the "Saved on this device (not synced)" label and the claim button', /not synced/.test(await offerText(p3)) && (await p3.locator('[data-claim-saved-profile]').count()) === 1, await offerText(p3));
    await p3.waitForTimeout(800);
    check('and it was sent to the account by the sync pass (so it is not lost with this browser)', rowsOf('owner_a').some((r) => r.host === 'local-shop.example'));
    await p3.click('[data-claim-saved-profile]'); await p3.waitForTimeout(500);
    check('"Claim for my account" removes the label', !/not synced/.test(await offerText(p3)) && (await p3.locator('[data-claim-saved-profile]').count()) === 0, await offerText(p3));
    await d3.close();

    // 5. account not set up (503) and offline: this device only, nothing breaks; later it catches up
    mode.m = 'table';
    const d4 = await newDevice(b, 'owner_c', mode); const p4 = await open(d4, 'owner_c');
    await p4.evaluate(() => window.__pa.make('https://bella-pizza.example', 'C Pizza')); await p4.waitForSelector('[data-save-to-clients]');
    await p4.click('button:has-text("Save to my clients")'); await p4.waitForSelector('[data-account-copy]', { timeout: 10000 }).catch(() => {});
    check('account not set up (503): the save still works on this device and the panel says "Kept on this device for now"', /Saved to your clients/.test(await p4.locator('[data-save-message]').innerText()) && (await p4.locator('[data-account-copy]').getAttribute('data-account-copy')) === 'device' && /Kept on this device for now/.test(await p4.locator('[data-account-copy]').innerText()));
    check('...and the account has nothing for owner C yet', rowsOf('owner_c').length === 0);
    mode.m = 'ok';
    await p4.reload({ waitUntil: 'domcontentloaded' }); await p4.waitForFunction(() => window.__paready === true); await p4.waitForTimeout(1500);
    check('once the account is available the next pass sends it up', rowsOf('owner_c').length === 1 && rowsOf('owner_c')[0].client.businessName === 'C Pizza');
    check('no page errors on any device', [p1, p2, pb, p3, p4].every((p) => p.errs.length === 0), [p1, p2, pb, p3, p4].flatMap((p) => p.errs).join('|'));
    await d4.close();

    // 6. phone width
    const dp = await newDevice(b, 'owner_a', mode, { width: 390, height: 1100 }); const pp = await open(dp, 'owner_a');
    await pp.waitForSelector('[data-use-saved-profile]', { timeout: 10000 }).catch(() => {});
    const ov = await pp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check('phone width (390): the offer fits with no sideways scroll', ov <= 0 && (await pp.locator('[data-use-saved-profile]').count()) === 1, String(ov));
    await pp.screenshot({ path: path.join(OUT, 'profile-account-mobile.png') }).catch(() => {});
    for (const c of [d1, d2, dp]) await c.close();
  } finally {
    await b.close();
    try { sh('dropdb', ['--if-exists', DB]); } catch { /* best effort */ }
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  const ok = checks.filter((c) => c.ok).length;
  fs.writeFileSync(path.join(OUT, 'results-profile-account.json'), JSON.stringify({ at: new Date().toISOString(), total: checks.length, passed: ok, checks }, null, 2));
  console.log(`${ok}/${checks.length} checks passed`); process.exit(ok === checks.length ? 0 : 1);
})().catch((e) => { console.error(e); try { sh('dropdb', ['--if-exists', DB]); } catch { /* */ } process.exit(1); });
