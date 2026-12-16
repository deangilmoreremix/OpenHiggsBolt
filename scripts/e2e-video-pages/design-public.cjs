// Design consistency check for the PUBLIC page additions: sales blocks and a cued video on contrasting designs, at 1500, 768 and 390.
// OUT=<dir> LABEL=before|after BASE=http://localhost:3111 node design-public.cjs   (needs the stand-in backend, see README.md)
const { chromium } = require('playwright'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111'; const OUT = process.env.OUT || require('node:os').tmpdir(); const LABEL = process.env.LABEL || 'after';
const DESIGNS = (process.env.DESIGNS || 'puck-starter,puck-neon,puck-pa-bistro,puck-poster').split(',');
(async () => {
  const { defaultConfig } = await import(path.resolve(__dirname, '../../src/lib/landingPages/templates.js'));
  const cues = JSON.stringify([{ id: 'c1', type: 'chapter', start: 0, label: 'Intro' }, { id: 'c2', type: 'chapter', start: 3, label: 'Details' }, { id: 'h1', type: 'hotspot', start: 0, end: 5, label: 'See pricing', x: 0.4, y: 0.4, action: { kind: 'link', value: 'https://example.com/pricing' } }]);
  const blocks = [
    { type: 'PackagesCard', props: { id: 'pk-e2e', title: 'Choose your plan', text: 'Pick the one that fits.', highlightLabel: 'Most popular', plans: [{ name: 'Starter', price: '49', currency: 'USD', interval: 'month', terms: '30-day guarantee', features: 'One personal video\nShared analytics', url: 'https://example.com/buy-1', highlighted: false }, { name: 'Pro', price: '129', currency: 'USD', interval: 'month', terms: 'Cancel any time', features: 'Everything in Starter\nPersonal links\nLead scoring', url: 'https://example.com/buy-2', highlighted: true }], offerLabel: 'Offer ends in', offerEndsAt: '2099-12-31T23:59:00Z' } },
    { type: 'CalculatorBlock', props: { id: 'calc-e2e', title: 'What could you save?', text: 'Move the sliders.', inputs: [{ key: 'calls', label: 'Calls handled per week', unit: 'calls', min: 0, max: 500, step: 5, default: 100 }, { key: 'minutes', label: 'Minutes saved per call', unit: 'min', min: 0, max: 30, step: 1, default: 5 }], resultLabel: 'Hours saved per month', resultUnit: 'h', decimals: 0, expression: '{"op":"div","args":[{"op":"mul","args":[{"op":"mul","args":[{"in":"calls"},{"in":"minutes"}]},4]},60]}', assumptions: 'Based on four weeks a month.' } },
    { type: 'ProposalAcceptance', props: { id: 'prop-e2e', title: 'Your proposal', proposalText: 'Hello {{firstname|there}}.\nWe will produce six personal videos.\nFirst delivery in two weeks.', version: 1, consentLabel: 'I have read this proposal and agree to proceed', buttonLabel: 'Accept this proposal', successText: 'Thank you.' } },
  ];
  const pages = {};
  for (const tpl of DESIGNS) {
    const cfg = defaultConfig(tpl, { title: 'Demo' }); const hero = ['SparkHero', 'Hero'].find((h) => JSON.stringify(cfg.puck).includes(`"type":"${h}"`));
    const put = (n) => { if (Array.isArray(n)) n.forEach(put); else if (n && typeof n === 'object') { if (hero && n.type === hero && n.props) n.props.viewerCues = cues; Object.values(n).forEach(put); } }; put(cfg.puck);
    cfg.puck.content.splice(Math.min(3, cfg.puck.content.length), 0, ...JSON.parse(JSON.stringify(blocks)).map((b) => ({ ...b, props: { ...b.props, id: `${b.props.id}-${tpl}` } })));
    pages[`Dsn${tpl.replace(/[^a-z0-9]/gi, '')}`.slice(0, 24)] = { id: `Dsn${tpl.replace(/[^a-z0-9]/gi, '')}`.slice(0, 24), clerk_user_id: 'user_x', title: `Demo ${tpl}`, video_url: 'https://cdn.test/clip.webm', poster_url: null, duration: 4, source: {}, config: cfg, published: true, view_count: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
  }
  await fetch('http://127.0.0.1:54399/__seed', { method: 'POST', body: JSON.stringify({ pages }) });
  const b = await chromium.launch({ args: ['--no-proxy-server'] });
  for (const W of [1500, 768, 390]) {
    const ctx = await b.newContext({ viewport: { width: W, height: 900 } });
    await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
    const p = await ctx.newPage(); await p.route(/clerk|cdn\.test/, (r) => r.abort());
    for (const id of Object.keys(pages)) {
      await p.goto(`${BASE}/p/${id}`, { waitUntil: 'domcontentloaded', timeout: 150000 }); await p.waitForTimeout(2500);
      const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      const el = p.locator('.pk-packages-wrap').first();
      if (await el.count()) await el.scrollIntoViewIfNeeded();
      await p.waitForTimeout(500);
      await p.screenshot({ path: path.join(OUT, `public-${id}-${LABEL}-${W}.png`), fullPage: true });
      console.log('saved', id, W, 'overflow', over);
    }
    await ctx.close();
  }
  await b.close();
})().catch((e) => { console.error('FAILED', e.message.slice(0, 300)); process.exit(1); });
