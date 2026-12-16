// Scenario A, one chained flow: create a page (from a website's saved result) -> edit -> save a draft -> reopen it -> publish -> see it public.
//   E2E_OUT=<dir> node scripts/e2e-video-pages/scenarios-a-flow.cjs
// STAND-IN: the website discovery itself is covered by features-discovery.cjs; here the page is created with the REAL createPage()
// server function from the structured result that discovery would hand over. The owner API routes need Clerk, so the REAL server functions
// (createPage / updatePage / saveDraft / getDraft / applyDraft / addVersion / restoreVersion) are called directly through the REAL
// supabase-js client against the stand-in Supabase REST server; the PUBLIC page is rendered by the real Next route in a real browser.
const { chromium } = require('playwright');
const L = require('./scenarios-lib.cjs');
const OWNER = 'owner_scenario_a';
const puck = (headline) => ({ content: [{ type: 'Hero', props: { id: 'h1', variant: 'copy-video-form', headline, subhead: 'Created from the website', bullets: [], buttons: [], formFields: [{ key: 'email', label: 'Email', type: 'email', required: true }], submitLabel: 'Send' } }], root: { props: {} }, zones: {} });

(async () => {
  const A = L.recorder('a-flow', 'A create from website, edit, save, reopen, publish', ['website discovery replaced by its structured result (covered by features-discovery.cjs)', 'owner API routes replaced by calling the real server functions directly (no Clerk)', 'stand-in Supabase REST server']);
  const S = await import('../../src/lib/landingPages/server/pages.js'); const D = await import('../../src/lib/landingPages/server/drafts.js');
  const { createClient } = require('@supabase/supabase-js'); const db = createClient(L.DB, 'fake', { auth: { persistSession: false } });
  const rej = async (p) => { try { await p; return null; } catch (e) { return e; } };
  const browser = await chromium.launch(); const ctx = await L.context(browser, { size: 'desktop' }); const pg = await L.newPage(ctx);
  const html = async (path, status) => { const r = await pg.goto(L.BASE + path, { waitUntil: 'domcontentloaded', timeout: 240000 }); return { status: r.status(), text: await pg.content(), body: await pg.locator('body').innerText().catch(() => '') }; };

  const slug = `scena-${L.RUN}`.slice(0, 30);
  // 1 create from the website result
  const row = await S.createPage(db, OWNER, { title: 'Acme Plumbing', videoUrl: 'https://cdn.test/clip.webm', posterUrl: 'https://img.test/p.png', duration: 6, source: { website: 'https://acme.example', from: 'website' }, config: { puck: puck('Fast plumbing in Austin') } });
  A.check('create: the page is saved as a private draft with the website result as its source', !!row.id && row.published === false && row.source.website === 'https://acme.example', JSON.stringify(row).slice(0, 300), 'create');
  const pub0 = await html(`/p/${row.id}`); A.check('create: the unpublished page is not visible to the public (404)', pub0.status === 404, pub0.status, 'create');

  // 2 edit and save a draft (autosave); the live page stays as it was
  const edited = puck('Same-day plumbing in Austin');
  await D.saveDraft(db, OWNER, row.id, { puck: edited, title: 'Acme Plumbing (edited)', baseUpdatedAt: row.updated_at });
  const d1 = await D.getDraft(db, OWNER, row.id);
  A.check('edit + save: the draft holds the edited headline and title', d1 && d1.puck.content[0].props.headline === 'Same-day plumbing in Austin' && d1.title === 'Acme Plumbing (edited)', JSON.stringify(d1).slice(0, 300), 'save');
  const live1 = await S.getOwnedPage(db, OWNER, row.id);
  A.check('edit + save: the saved page row itself still has the original headline (a draft is not a publish)', live1.config.puck.content[0].props.headline === 'Fast plumbing in Austin', JSON.stringify(live1.config.puck.content[0].props.headline), 'save');

  // 3 reopen: a new client (new connection) sees the same draft; a version is kept
  const db2 = createClient(L.DB, 'fake', { auth: { persistSession: false } });
  const d2 = await D.getDraft(db2, OWNER, row.id);
  A.check('reopen: a new session reads the same draft back', d2 && d2.puck.content[0].props.headline === 'Same-day plumbing in Austin', JSON.stringify(d2).slice(0, 200), 'reopen');
  const other = await rej(D.getDraft(db2, 'someone_else', row.id)); const otherRead = other ? 'error' : await D.getDraft(db2, 'someone_else', row.id);
  A.check('reopen: another owner cannot read that draft', other !== null || !otherRead, JSON.stringify(otherRead).slice(0, 200), 'reopen');
  await D.addVersion(db, OWNER, row.id, { puck: edited, title: 'Acme Plumbing (edited)', label: 'before publish' });
  const vs = await D.listVersions(db, OWNER, row.id);
  A.check('save: a version of the edit is listed in the history', Array.isArray(vs) && vs.length >= 1, JSON.stringify(vs).slice(0, 200), 'save');

  // 4 publish: apply the draft, claim a slug, publish
  // The editor loads the draft (applyDraft only returns its content) and the Save / Publish button writes it with updatePage.
  const applied = await D.applyDraft(db, OWNER, row.id);
  A.check('publish: loading the draft gives the edited headline and title for the editor (nothing is written yet)', applied.puck.content[0].props.headline === 'Same-day plumbing in Austin' && (await S.getOwnedPage(db, OWNER, row.id)).config.puck.content[0].props.headline === 'Fast plumbing in Austin', JSON.stringify(applied.puck.content[0].props.headline), 'publish');
  const cfg = { ...live1.config, puck: applied.puck, publish: { slug, visibility: 'public', seoTitle: 'Acme Plumbing in Austin', seoDescription: 'Same-day plumbing.' } };
  const pubd = await rej(S.updatePage(db, OWNER, row.id, { title: applied.title, config: cfg, published: true }));
  A.check('publish: publishing with a slug, title and description is accepted', pubd === null, pubd && pubd.message, 'publish');
  const res = await html(`/p/${slug}`);
  A.check('publish: the public page opens at its slug with the edited headline in the server-rendered HTML', res.status === 200 && /Same-day plumbing in Austin/.test(res.text) && !/Fast plumbing in Austin/.test(res.text), `${res.status}`, 'publish');
  A.check('publish: the page title carries the SEO title', /<title[^>]*>[^<]*Acme Plumbing in Austin/.test(res.text), (res.text.match(/<title[^>]*>[^<]*/) || [''])[0], 'publish');

  // 5 edit again after publishing: the public page does not change until it is applied
  await D.saveDraft(db, OWNER, row.id, { puck: puck('Work in progress headline'), title: 'Acme Plumbing', baseUpdatedAt: (await S.getOwnedPage(db, OWNER, row.id)).updated_at });
  const res2 = await html(`/p/${slug}`);
  A.check('edit after publishing: an unsaved-to-live draft does not change the public page', /Same-day plumbing in Austin/.test(res2.text) && !/Work in progress headline/.test(res2.text), res2.status, 'publish');

  // 6 unpublish
  await S.updatePage(db, OWNER, row.id, { published: false });
  const res3 = await html(`/p/${slug}`);
  A.check('unpublish: the page stops being public (404)', res3.status === 404, res3.status, 'publish');
  await S.deletePage(db, OWNER, row.id).catch(() => {});
  await browser.close(); process.exit(A.save() ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
