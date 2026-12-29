// Offer clock in the BROWSER: a public page left open drops an offer when its end time passes, without a reload.
//   E2E_OUT=<dir> SPECS=offer-clock bash scripts/e2e-video-pages/run.sh
// STAND-INS: Supabase REST (in memory, not Postgres, no RLS); Clerk signed out; the browser clock is Playwright's fake clock (page.clock): the offers end
// minutes after the page is opened and the clock is advanced to a few seconds before, then past, the end. No live production page. NOT production verification.
// Cases: (1) a sender offer ending in a few (fake) seconds disappears while the page stays open, its neighbour that ends later stays;
// (2) an offer already ended on load is absent from the server HTML and the browser; (3) the prospect's own offer (personal link) and the sender's offer
// have separate clocks and neither outlives its own end, and a visitor without the personal link never sees the prospect's offer.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const L = require('./scenarios-lib.cjs');
const R = L.recorder('offer-clock', 'Offer clock in the browser', ['Supabase REST (in memory, not Postgres, no RLS)', 'Clerk signed out', 'browser time is the Playwright fake clock (page.clock), advanced to a few seconds before and after each offer end', 'NOT production verification']);
const ck = (label, ok, detail) => R.check(label, ok, detail);
const PAGE = `oclock-${L.RUN}`.slice(0, 30); const CID = `ocp${L.RUN}`.slice(0, 20).padEnd(10, '0'); const OWNER = 'owner_offer_clock';
const MIN = 60000;

const puck = (t0) => {
  const p = L.clone(L.seedJson.pages.StartPage01.config.puck);
  const iso = (ms) => new Date(t0 + ms).toISOString();
  p.content = p.content.filter((c) => c.type === 'Hero' || c.type === 'Footer');
  const at = Math.min(1, p.content.length);
  p.content.splice(at, 0, { type: 'ProfileCards', props: { id: 'oc-offers', role: 'offers', title: 'Sender offers', text: '', items: [
    { title: 'SENDER-SHORT-OFFER', text: 'ends in a few seconds', validUntil: iso(5 * MIN) },
    { title: 'SENDER-LONG-OFFER', text: 'ends much later', validUntil: iso(60 * MIN) },
    { title: 'SENDER-ENDED-OFFER', text: 'already over', validUntil: iso(-60 * MIN) } ] } });
  return p;
};
const variant = (t0) => ({ headline: 'Made for Prospect Co', offer: { name: 'PROSPECT-OWN-OFFER', description: 'the prospect business offer', by: 'Prospect Co', endsAt: new Date(t0 + 10 * MIN).toISOString() } });

(async () => {
  const t0 = Date.now();
  await L.seed({ [PAGE]: L.pageRow(PAGE, puck(t0), { clerk_user_id: OWNER, video_url: 'https://cdn.test/clip.webm' }) },
    { [CID]: L.contactRow(CID, PAGE, { firstname: 'Pat', company: 'Prospect Co', variant: variant(t0) }, OWNER) });
  const browser = await chromium.launch();
  const open = async (qs) => {
    const ctx = await L.context(browser, { size: 'desktop' }); const p = await L.newPage(ctx);
    await p.clock.install({ time: new Date(t0) });   // the browser clock starts at the moment the offers were dated from (the server uses the real time), then runs on its own
    const r = await L.openPublic(p, PAGE, qs).catch(async () => L.openPublic(p, PAGE, qs));   // one retry: a cold dev-server compile can stall the first request
    return { ctx, p, ...r };
  };
  const text = (p) => p.locator('body').innerText();
  try {
    // (1) + (2) sender offers, page left open
    const a = await open('');
    ck('server HTML: live offers drawn, the ended one is not in the HTML at all', a.html.includes('SENDER-SHORT-OFFER') && a.html.includes('SENDER-LONG-OFFER') && !a.html.includes('SENDER-ENDED-OFFER'), a.html.length);
    let t = await text(a.p);
    ck('browser on load: both live offers visible, the ended one absent', t.includes('SENDER-SHORT-OFFER') && t.includes('SENDER-LONG-OFFER') && !t.includes('SENDER-ENDED-OFFER'), t.slice(0, 300));
    ck('a visitor without the personal link never sees the prospect offer', !t.includes('PROSPECT-OWN-OFFER') && !a.html.includes('PROSPECT-OWN-OFFER'), '');
    const browserNow = await a.p.evaluate(() => Date.now()); await a.p.clock.fastForward(Math.max(1, t0 + 5 * MIN - 3000 - browserNow));   // the fake clock also runs while the page loads: jump to exactly 3 s before the end await a.p.waitForTimeout(500); t = await text(a.p);
    ck('3 seconds before its end the short offer is still shown', t.includes('SENDER-SHORT-OFFER'), t.slice(0, 300));
    await a.p.clock.runFor(4000); await a.p.waitForTimeout(800); t = await text(a.p);
    ck('page left open: the short offer disappears when its end passes, without a reload', !t.includes('SENDER-SHORT-OFFER'), t.slice(0, 300));
    ck('the offer that ends later stays, and the rest of the page stays', t.includes('SENDER-LONG-OFFER') && t.length > 100 && a.p.errs.length === 0, `${t.length} ${a.p.errs.join('|')}`);
    await a.p.clock.fastForward(60 * MIN); await a.p.waitForTimeout(800); t = await text(a.p);
    ck('later still: the long offer is removed at its own end too', !t.includes('SENDER-LONG-OFFER') && !t.includes('SENDER-SHORT-OFFER'), t.slice(0, 300));
    await a.ctx.close();

    // (3) a prospect's page: two separate clocks
    const b = await open(`?c=${CID}`);
    t = await text(b.p);
    ck('prospect page: the prospect\'s own offer and the sender\'s offer are both shown, labelled separately', t.includes('PROSPECT-OWN-OFFER') && t.includes('SENDER-SHORT-OFFER') && /Offer from Prospect Co/.test(t), t.slice(0, 400));
    { const n = await b.p.evaluate(() => Date.now()); await b.p.clock.fastForward(Math.max(1, t0 + 5 * MIN + 1000 - n)); } await b.p.waitForTimeout(800); t = await text(b.p);
    ck('the sender\'s short offer ended; the prospect\'s offer (ends later) is untouched', !t.includes('SENDER-SHORT-OFFER') && t.includes('PROSPECT-OWN-OFFER') && t.includes('SENDER-LONG-OFFER'), t.slice(0, 400));
    { const n = await b.p.evaluate(() => Date.now()); await b.p.clock.fastForward(Math.max(1, t0 + 10 * MIN + 1000 - n)); } await b.p.waitForTimeout(800); t = await text(b.p);
    ck('the prospect\'s offer disappears at its own end; the sender\'s long offer is untouched', !t.includes('PROSPECT-OWN-OFFER') && t.includes('SENDER-LONG-OFFER'), t.slice(0, 400));
    ck('no page errors', b.p.errs.length === 0, b.p.errs.join('|'));
    await b.ctx.close();

    // a browser whose clock is already past the end: absent on load although the server HTML was fresh
    const ctx = await L.context(browser, { size: 'desktop' }); const p = await L.newPage(ctx);
    await p.clock.install({ time: new Date(t0 + 20 * MIN) });
    const late = await L.openPublic(p, PAGE, `?c=${CID}`); t = await text(p);
    ck('a page opened after the end (browser clock) shows no ended offer, though the server HTML was fresh', late.html.includes('SENDER-SHORT-OFFER') && !t.includes('SENDER-SHORT-OFFER') && !t.includes('PROSPECT-OWN-OFFER') && t.includes('SENDER-LONG-OFFER'), t.slice(0, 300));
    await ctx.close();
  } catch (e) { ck('spec ran to the end', false, e && e.stack || e); }
  await browser.close();
  process.exit(R.save() ? 1 : 0);
})();
