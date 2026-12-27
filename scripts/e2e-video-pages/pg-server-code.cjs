// Runs the REAL Video Pages server functions (src/lib/landingPages/server/{library,drafts,pages}.js) against a REAL, migrated, throwaway
// local Postgres 16 (see supabase/tests/run-video-pages-server-code.sh). Not production: a local database, never a real project.
//   PGDATABASE=<db> node scripts/e2e-video-pages/pg-server-code.cjs
const assert = require('node:assert/strict');
const pgDb = require('./pgdb.cjs');
const db = pgDb(process.env.PGDATABASE);
let pass = 0; const t = async (name, fn) => { try { await fn(); pass += 1; console.log('PASS ' + name); } catch (e) { console.log('FAIL ' + name + '\n  ' + (e && e.stack || e)); process.exitCode = 1; } };
const rej = async (p) => { try { await p; return null; } catch (e) { return e; } };
(async () => {
  const L = await import('../../src/lib/landingPages/server/library.js');
  const D = await import('../../src/lib/landingPages/server/drafts.js');
  const P = await import('../../src/lib/landingPages/server/pages.js');
  const { makeSavedSection, makeSavedTemplate } = await import('../../src/lib/landingPages/enhance/library.js');
  const { makeSavedKit } = await import('../../src/lib/landingPages/enhance/brandKits.js');
  const { defaultConfig } = await import('../../src/lib/landingPages/templates.js');
  const data = { content: [{ type: 'TextBlock', props: { id: 'a', title: 'Hello', text: 'x', apiKey: 'sk-secret' } }], root: { props: {} }, zones: {} };
  const sec = (n, at) => makeSavedSection({ data, index: 0, name: n, now: at }).section;
  const tpl = (n, at) => makeSavedTemplate({ config: { template: 'clean', puck: data, publish: { slug: 'mine' }, video_url: 'https://v.test/a.mp4' }, name: n, now: at }).template;
  const kit = (n, at) => makeSavedKit({ kit: { colors: ['#b91c1c'], fonts: ['Inter'], logoUrl: 'https://cdn.test/l.png', tagline: 'hi' }, name: n, now: at }).kit;
  const T = (d) => Date.UTC(2026, 5, d);

  await t('library: save the three kinds, list them back newest first, split by kind', async () => {
    await L.saveLibraryItem(db, 'owner_a', 'section', sec('Pricing', T(1)));
    await L.saveLibraryItem(db, 'owner_a', 'section', sec('Hero', T(2)));
    await L.saveLibraryItem(db, 'owner_a', 'template', tpl('Spring', T(1)));
    await L.saveLibraryItem(db, 'owner_a', 'brand_kit', kit('Joe', T(1)));
    const lib = await L.listLibrary(db, 'owner_a');
    assert.deepEqual(lib.sections.map((s) => s.name), ['Hero', 'Pricing']);
    assert.deepEqual(lib.templates.map((s) => s.name), ['Spring']);
    assert.deepEqual(lib.kits.map((s) => s.name), ['Joe']);
    assert.equal(lib.kits[0].kit.colors[0], '#b91c1c');
  });
  await t('library: the stored row has the owner, lifted columns and no credential-like setting', async () => {
    const rows = JSON.parse(db.sql(`select json_agg(t) from (select clerk_user_id, kind, item_id, name, version, data::text from public.landing_page_library_items order by kind, item_id) t`));
    assert.ok(rows.every((r) => r.clerk_user_id === 'owner_a'));
    assert.ok(!rows.some((r) => /sk-secret|apiKey|private-slug|v\.test/.test(r.data)));
  });
  await t('library: another owner sees none of it and cannot delete it', async () => {
    assert.deepEqual(await L.listLibrary(db, 'owner_b'), { sections: [], templates: [], kits: [] });
    await L.removeLibraryItem(db, 'owner_b', 'section', (await L.listLibrary(db, 'owner_a')).sections[0].id);
    assert.equal((await L.listLibrary(db, 'owner_a')).sections.length, 2);
  });
  await t('library: the same name under a new id replaces the old item (one per name); the same id again updates it', async () => {
    const before = (await L.listLibrary(db, 'owner_a')).templates[0];
    const r = await L.saveLibraryItem(db, 'owner_a', 'template', { ...tpl('SPRING', T(5)), id: 'tpl_other' });
    assert.equal(r.replaced, 1);
    assert.deepEqual((await L.listLibrary(db, 'owner_a')).templates.map((x) => x.id), ['tpl_other']);
    await L.saveLibraryItem(db, 'owner_a', 'template', { ...tpl('SPRING', T(6)), id: 'tpl_other', version: 2 });
    assert.equal((await L.listLibrary(db, 'owner_a')).templates[0].version, 2);
    assert.notEqual(before.id, 'tpl_other');
  });
  await t('library: the per-kind limit answers 409 LIBRARY_FULL, and the database backstop (54000) is mapped the same way', async () => {
    for (let i = 0; i < L.KIND_LIMITS.brand_kit; i += 1) await L.saveLibraryItem(db, 'owner_c', 'brand_kit', kit(`Kit ${i}`, T(1) + i));
    const e = await rej(L.saveLibraryItem(db, 'owner_c', 'brand_kit', kit('One more', T(9))));
    assert.equal(e.status, 409); assert.equal(e.code, 'LIBRARY_FULL');
    db.sql(`insert into public.landing_page_library_items (clerk_user_id, kind, item_id, name, data) select 'owner_d', 'section', 'sec_' || i, 'S' || i, '{}' from generate_series(1, 100) i`);
    // the trigger refuses the 101st row of a kind; the builder reports it as { error } (like PostgREST) with the SQLSTATE
    const r = await db.from('landing_page_library_items').insert({ clerk_user_id: 'owner_d', kind: 'section', item_id: 'sec_y', name: 'y', data: {} });
    assert.equal(r.error.code, '54000');
  });
  await t('library: delete works, and a bad kind / id never reaches the database', async () => {
    const id = (await L.listLibrary(db, 'owner_a')).kits[0].id;
    await L.removeLibraryItem(db, 'owner_a', 'brand_kit', id);
    assert.equal((await L.listLibrary(db, 'owner_a')).kits.length, 0);
    assert.equal((await rej(L.removeLibraryItem(db, 'owner_a', 'page', 'x'))).code, 'BAD_KIND');
    assert.equal((await rej(L.removeLibraryItem(db, 'owner_a', 'section', "x'; drop table landing_pages; --"))).code, 'BAD_ITEM');
    assert.equal(db.sql('select count(*) from public.landing_pages'), '0');
  });

  // ---------------- drafts and versions (VP-035, VP-036) through the real create/update page code
  const page = await P.createPage(db, 'owner_a', { title: 'T', videoUrl: 'https://cdn.x.io/v.mp4', config: defaultConfig('puck-starter') });
  const base = page.updated_at;
  const puck = (n) => ({ content: [{ type: 'TextBlock', props: { id: 'a', title: n, text: '' } }], root: { props: {} }, zones: {} });
  await t('drafts: save, read back, replace in place, and the live page is never touched', async () => {
    await D.saveDraft(db, 'owner_a', page.id, { puck: puck('one'), title: 'T', baseUpdatedAt: base });
    await D.saveDraft(db, 'owner_a', page.id, { puck: puck('two'), title: 'T2', baseUpdatedAt: base });
    const d = await D.getDraft(db, 'owner_a', page.id);
    assert.equal(d.puck.content[0].props.title, 'two');
    assert.equal(db.sql(`select count(*) from public.landing_page_drafts where page_id = '${page.id}'`), '1');
    assert.equal((await P.getOwnedPage(db, 'owner_a', page.id)).title, 'T');
  });
  await t('drafts: another owner gets a plain 404 for the page and nothing of the draft', async () => {
    assert.equal((await rej(D.getDraft(db, 'owner_b', page.id))).status, 404);
    assert.equal((await rej(D.saveDraft(db, 'owner_b', page.id, { puck: puck('x'), baseUpdatedAt: base }))).status, 404);
  });
  await t('drafts: a live page that changed since the draft started is a 409 DRAFT_CONFLICT', async () => {
    await P.updatePage(db, 'owner_a', page.id, { title: 'Changed elsewhere' });
    const e = await rej(D.saveDraft(db, 'owner_a', page.id, { puck: puck('late'), baseUpdatedAt: base }));
    assert.equal(e.status, 409); assert.equal(e.code, 'DRAFT_CONFLICT');
  });
  await t('versions: the newest 20 are kept (code and trigger), listing is newest first, a version can be read and deleted', async () => {
    for (let i = 1; i <= 23; i += 1) await D.addVersion(db, 'owner_a', page.id, { puck: puck(`v${i}`), label: `L${i}` });
    const list = await D.listVersions(db, 'owner_a', page.id);
    assert.equal(list.length, 20);
    assert.equal(db.sql(`select count(*) from public.landing_page_versions where page_id = '${page.id}'`), '20');
    const one = await D.getVersion(db, 'owner_a', page.id, list[0].id);
    assert.equal(one.puck.content[0].props.title, 'v23');
    await D.deleteVersion(db, 'owner_a', page.id, list[0].id);
    assert.equal((await D.listVersions(db, 'owner_a', page.id)).length, 19);
    assert.equal((await rej(D.listVersions(db, 'owner_b', page.id))).status, 404);
  });
  await t('drafts: a missing table is reported as 503 DRAFTS_UNAVAILABLE (fail-soft until the migration is applied)', async () => {
    const hold = db.sql('alter table public.landing_page_drafts rename to landing_page_drafts_x');
    const e = await rej(D.getDraft(db, 'owner_a', page.id));
    db.sql('alter table public.landing_page_drafts_x rename to landing_page_drafts');
    assert.equal(e.status, 503); assert.equal(e.code, 'DRAFTS_UNAVAILABLE'); void hold;
  });
  await t('library: a missing table is reported as 503 LIBRARY_UNAVAILABLE (fail-soft until the migration is applied)', async () => {
    db.sql('alter table public.landing_page_library_items rename to landing_page_library_items_x');
    const e = await rej(L.listLibrary(db, 'owner_a')); const e2 = await rej(L.saveLibraryItem(db, 'owner_a', 'section', sec('x', T(1))));
    db.sql('alter table public.landing_page_library_items_x rename to landing_page_library_items');
    assert.equal(e.code, 'LIBRARY_UNAVAILABLE'); assert.equal(e2.code, 'LIBRARY_UNAVAILABLE');
  });
  // ---------------- the publish checks and custom link names (VP-044 / VP-105) through the real updatePage
  const pub = await P.createPage(db, 'owner_a', { title: 'Publish me', videoUrl: 'https://cdn.x.io/v.mp4', config: defaultConfig('puck-starter') });
  const broken = JSON.parse(JSON.stringify(pub.config)); const withText = (n) => ({ ...broken, puck: { ...broken.puck, content: [{ type: 'TextBlock', props: { id: 'tb', title: n, text: 'x' } }] } });
  await t('publish check: a page with a critical problem is refused with 422 PUBLISH_BLOCKED and stays unpublished (needs no migration)', async () => {
    const bad = { ...pub.config, puck: { ...pub.config.puck, content: [{ type: 'Hero', props: { id: 'h1', headline: '', primaryLabel: 'Go', primaryHref: 'javascript:alert(1)' } }] } };
    const e = await rej(P.updatePage(db, 'owner_a', pub.id, { config: bad, published: true }));
    assert.ok(e, 'the broken page must be refused'); assert.equal(e.status, 422); assert.equal(e.code, 'PUBLISH_BLOCKED');
    assert.equal(db.sql(`select published from public.landing_pages where id = '${pub.id}'`), 'f');
  });
  await t('publish check: a clean page publishes, and unpublishing is never blocked', async () => {
    const ok = await P.updatePage(db, 'owner_a', pub.id, { config: withText('Hello there'), published: true });
    assert.equal(ok.published, true);
    assert.equal((await P.updatePage(db, 'owner_a', pub.id, { published: false })).published, false);
  });
  await t('link names: the claim is one statement with the save; a second owner is refused with 409 SLUG_TAKEN and saves nothing', async () => {
    const mine = await P.updatePage(db, 'owner_a', pub.id, { config: { ...withText('Hello there'), publish: { slug: 'Spring-Offer' } } });
    assert.equal(db.sql(`select slug from public.landing_pages where id = '${pub.id}'`), 'spring-offer');
    const other = await P.createPage(db, 'owner_b', { title: 'B', videoUrl: 'https://cdn.x.io/b.mp4', config: defaultConfig('puck-starter') });
    const e = await rej(P.updatePage(db, 'owner_b', other.id, { title: 'B2', config: { ...withText('B text'), publish: { slug: 'spring-offer' } } }));
    assert.equal(e.status, 409); assert.equal(e.code, 'SLUG_TAKEN');
    assert.equal(db.sql(`select title from public.landing_pages where id = '${other.id}'`), 'B');
    assert.ok(mine);
  });
  await t('link names: until the migration is applied (no slug column) the page still saves and the name stays in its settings', async () => {
    db.sql('alter table public.landing_pages rename column slug to slug_hold');
    const saved = await P.updatePage(db, 'owner_a', pub.id, { config: { ...withText('Hello again'), publish: { slug: 'spring-offer' } } });
    db.sql('alter table public.landing_pages rename column slug_hold to slug');
    assert.equal(saved.config.publish.slug, 'spring-offer');
  });
  console.log(`${pass} checks passed${process.exitCode ? ' (some FAILED)' : ''}`);
})();
