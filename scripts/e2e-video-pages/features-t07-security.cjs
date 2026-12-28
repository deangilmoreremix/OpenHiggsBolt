// Task 07 WORKFLOW E: security isolation probes against the REAL Next routes (HTTP) and the REAL server data layer (two owners, A and B).
//   PORT=3741 FAKE_PORT=54741 NEXT_CMD="node node_modules/next/dist/bin/next" NEXT_BUNDLER_FLAG="" SPECS=t07-security bash scripts/e2e-video-pages/run.sh
// HONEST LABELS: Supabase is the in-memory REST stand-in (NOT Postgres, NO RLS); Clerk is signed out (dummy keys), so the owner ROUTES can only be probed
// signed out here (401). Owner A / owner B are exercised through the REAL server functions (getOwnedPage, updatePage, ...) with the owner id as the route would
// pass it; the same routes with a signed-in B are proved by src/lib/landingPages/__tests__/securityIsolation.test.ts. RLS and grants: docs/video-pages/SCHEMA_CONTRACT.md.
const fs = require('fs'); const path = require('path');
process.env.E2E_IP_OCTET = process.env.E2E_IP_OCTET || String(20 + (Date.now() % 200));
const L = require('./scenarios-lib.cjs');
const R = L.recorder('t07-security', 'Task 07 security isolation', ['Supabase REST (stand-in, in memory, not Postgres, no RLS)', 'Clerk signed out (dummy keys)', 'owner A / B through the REAL server functions, not signed-in HTTP']);
const { check } = R;
const A = 'user_t07a'; const B = 'user_t07b';
const P_LIVE = 't07LivePageA01'; const P_DRAFT = 't07DraftPageA1'; const P_OTHER = 't07LivePageB01';
const C_OK = 't07ContactOk01'; const C_REV = 't07ContactRev01'; const C_B = 't07ContactB0001';
const SECRET = ['t07-a-private@example.com', 'PRIVATE-NOTE-A', 'Secret Prospect Co', 'OWNER-PROFILE-SECRET'];
const ip = (n) => ({ 'x-forwarded-for': `10.${process.env.E2E_IP_OCTET}.7.${n}` });
const get = (u, h = {}) => fetch(L.BASE + u, { headers: h, redirect: 'manual' });
const post = (u, body, h = {}, raw) => fetch(L.BASE + u, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: raw ?? JSON.stringify(body) });
const hero = { type: 'Hero', props: { id: 'hero-t07', variant: 'copy-video-form', headline: 'T07 page for {{company}}', subhead: 'Watch.', bullets: [], buttons: [], showForm: 'no', formFields: [] } };
const puck = { content: [hero, { type: 'TextBlock', props: { id: 'tb-t07', eyebrow: '', title: 'More', text: 'Plain words. '.repeat(20), align: 'center' } }], root: { props: { design: 'clean', accent: '#2563eb', background: '#ffffff', text: '#0f172a', surface: '' } }, zones: {} };

(async () => {
  const profile = { businessProfile: { name: 'OWNER-PROFILE-SECRET', email: 't07-a-private@example.com' } };
  await L.seed({
    [P_LIVE]: L.pageRow(P_LIVE, puck, { clerk_user_id: A, config: { ...profile } }),
    [P_DRAFT]: L.pageRow(P_DRAFT, puck, { clerk_user_id: A, published: false }),
    [P_OTHER]: L.pageRow(P_OTHER, puck, { clerk_user_id: B }),
  }, {
    [C_OK]: L.contactRow(C_OK, P_LIVE, { firstname: 'Maya', company: 'Brightline', email: 't07-a-private@example.com', notes: 'PRIVATE-NOTE-A' }, A),
    [C_REV]: L.contactRow(C_REV, P_LIVE, { firstname: 'Revoked', company: 'Secret Prospect Co', email: 'rev@example.com', linkRevoked: true }, A),
    [C_B]: L.contactRow(C_B, P_OTHER, { firstname: 'Bea', company: 'BPrivate', email: 'bea-private@example.com' }, B),
  }, { resetLeads: true });

  // ---------------------------------------------------------------- signed out: owner routes
  const ownerRoutes = [['GET', '/api/landing-pages'], ['POST', '/api/landing-pages'], ['GET', `/api/landing-pages/${P_LIVE}`], ['PATCH', `/api/landing-pages/${P_LIVE}`], ['DELETE', `/api/landing-pages/${P_LIVE}`],
    ['GET', `/api/landing-pages/${P_LIVE}/draft`], ['PUT', `/api/landing-pages/${P_LIVE}/draft`], ['GET', `/api/landing-pages/${P_LIVE}/versions`], ['GET', `/api/landing-pages/${P_LIVE}/contacts`], ['POST', `/api/landing-pages/${P_LIVE}/contacts`],
    ['DELETE', `/api/landing-pages/${P_LIVE}/contacts?contactId=${C_OK}`], ['GET', `/api/landing-pages/${P_LIVE}/contacts/stats`], ['POST', `/api/landing-pages/${P_LIVE}/contacts/${C_OK}/revoke`], ['PUT', `/api/landing-pages/${P_LIVE}/contacts/${C_OK}/variant`],
    ['GET', `/api/landing-pages/${P_LIVE}/leads`], ['PATCH', `/api/landing-pages/${P_LIVE}/leads`], ['GET', `/api/landing-pages/${P_LIVE}/stats`], ['GET', `/api/landing-pages/${P_LIVE}/interactions`], ['GET', `/api/landing-pages/${P_LIVE}/heat`],
    ['GET', `/api/landing-pages/${P_LIVE}/response?path=${P_LIVE}/x.webm`], ['GET', `/api/landing-pages/${P_LIVE}/form-settings`], ['PUT', `/api/landing-pages/${P_LIVE}/form-settings`], ['GET', '/api/landing-pages/library'], ['PUT', '/api/landing-pages/library'], ['DELETE', '/api/landing-pages/library?kind=section&id=x']];   // /api/personalization/business-profiles answers 500 here (personalization env vars are not set in the stand-in); its owner-from-auth rule is proved in businessProfilesIsolation.test.ts

  const before = JSON.stringify(await L.state());
  for (const [m, u] of ownerRoutes) {
    const r = await fetch(L.BASE + u, { method: m, headers: { 'content-type': 'application/json', ...ip(1) }, body: ['GET', 'DELETE'].includes(m) ? undefined : '{}' });
    const t = await r.text();
    check(`signed out ${m} ${u.replace(P_LIVE, '<A page>').replace(/\?.*/, '')}: 401 and no data`, r.status === 401 && !SECRET.some((s) => t.includes(s)), `${r.status} ${t.slice(0, 80)}`);
  }
  const afterState = await L.state();
  check('signed-out owner calls changed nothing in the database', JSON.stringify({ ...afterState, events: [] }) === JSON.stringify({ ...JSON.parse(before), events: [] }), 'state differs');

  // ---------------------------------------------------------------- owner A / B on the REAL server functions
  const srv = await import(path.join(__dirname, '../../src/lib/landingPages/server/pages.js'));
  const leadsSrv = await import(path.join(__dirname, '../../src/lib/landingPages/server/leadsHeat.js'));
  const draftsSrv = await import(path.join(__dirname, '../../src/lib/landingPages/server/drafts.js'));
  const variantSrv = await import(path.join(__dirname, '../../src/lib/landingPages/server/contactVariantAdmin.js'));
  const { createClient } = require('@supabase/supabase-js');
  const db = createClient(L.DB, 'fake', { auth: { persistSession: false } });
  const denied = async (label, fn) => { let e; try { await fn(); } catch (x) { e = x; } check(`owner B ${label}: refused (404) and A's data untouched`, !!e && (e.status === 404 || e.code === 'NOT_FOUND'), e ? `${e.status} ${e.code}` : 'it succeeded'); };
  await denied('reads A\'s page', () => srv.getOwnedPage(db, B, P_LIVE));
  await denied('updates A\'s page', () => srv.updatePage(db, B, P_LIVE, { title: 'HACKED' }));
  await denied('publishes A\'s draft', () => srv.updatePage(db, B, P_DRAFT, { published: true }));
  await denied('unpublishes A\'s page', () => srv.updatePage(db, B, P_LIVE, { published: false }));
  await denied('deletes A\'s page', () => srv.deletePage(db, B, P_LIVE));
  await denied('lists A\'s personal links', () => srv.listContacts(db, B, P_LIVE));
  await denied('creates a personal link on A\'s page', () => srv.addContacts(db, B, P_LIVE, [{ fields: { firstname: 'Evil' } }]));
  await denied('removes A\'s personal link', () => srv.removeContact(db, B, P_LIVE, C_OK));
  await denied('disables A\'s personal link', () => variantSrv.setLinkRevoked(db, B, P_LIVE, C_OK, true));
  await denied('regenerates A\'s personal page', () => variantSrv.setContactVariant(db, B, P_LIVE, C_OK, { headline: 'Hacked' }));
  await denied('reads A\'s leads (list / export)', () => leadsSrv.pageLeads(db, B, P_LIVE));
  await denied('reads A\'s heat', () => leadsSrv.pageHeat(db, B, P_LIVE));
  await denied('reads A\'s stats', () => srv.pageStats(db, B, P_LIVE));
  await denied('reads A\'s per-link stats', () => srv.contactStats(db, B, P_LIVE));
  await denied('reads A\'s draft', () => draftsSrv.getDraft(db, B, P_LIVE));
  await denied('writes A\'s draft', () => draftsSrv.saveDraft(db, B, P_LIVE, { puck }));
  await denied('lists A\'s versions', () => draftsSrv.listVersions(db, B, P_LIVE));
  const s = await L.state();
  check('A\'s page still has its title, owner and publish state', s.pages[P_LIVE].title !== 'HACKED' && s.pages[P_LIVE].clerk_user_id === A && s.pages[P_LIVE].published === true && s.pages[P_DRAFT].published === false, '');
  check('A\'s contacts are all still there, none added or revoked by B', s.contacts[C_OK] && !s.contacts[C_OK].fields.linkRevoked && !Object.values(s.contacts).some((c) => c.fields && c.fields.firstname === 'Evil'), '');
  const mine = await srv.getOwnedPage(db, A, P_LIVE);
  check('control: owner A can read their own page and contacts (the refusals are about the owner)', mine.id === P_LIVE && (await srv.listContacts(db, A, P_LIVE)).length >= 2, '');

  // ---------------------------------------------------------------- public pages and personal links
  const html = async (u, h = {}) => { const r = await get(u, { ...ip(2), ...h }); return { status: r.status, text: await r.text() }; };
  for (const [label, id] of [['unpublished page', P_DRAFT], ['unknown page id', 't07NoSuchPage1'], ['malformed id', 'bad%20id%3Cscript%3E']]) {
    const r = await html(`/p/${id}`);
    check(`public ${label}: 404 and no page content`, r.status === 404 && !r.text.includes('T07 page'), `${r.status}`);
  }
  const rsc = async (u) => { const r = await get(u, { ...ip(3), RSC: '1' }); return { status: r.status, text: await r.text() }; };
  const own = await html(`/p/${P_LIVE}?c=${C_OK}`); const ownRsc = await rsc(`/p/${P_LIVE}?c=${C_OK}`);
  check('personal link shows only its own business (200, Brightline)', own.status === 200 && own.text.includes('Brightline'), `${own.status}`);
  for (const [label, r] of [['HTML', own], ['RSC payload', ownRsc]]) {
    check(`personal link ${label}: no contact e-mail, notes, other prospects, owner id or private profile`, ![...SECRET, 'rev@example.com', 'bea-private', 'BPrivate', 'Revoked', A, B].some((x) => r.text.includes(x)), SECRET.concat(['rev@example.com', A]).filter((x) => r.text.includes(x)).join(','));
  }
  for (const [label, qs, bad] of [['revoked link', C_REV, 'Secret Prospect Co'], ['guessed id', 't07Guess00001', 'Brightline'], ['a contact of another page', C_B, 'BPrivate'], ['another page\'s contact on a draft page', C_OK, 'Brightline']]) {
    const page = label.includes('draft') ? P_DRAFT : P_LIVE;
    const r = await html(`/p/${page}?c=${qs}`); const rr = await rsc(`/p/${page}?c=${qs}`);
    const ok = label.includes('draft') ? r.status === 404 : r.status === 200 && !r.text.includes(bad) && !rr.text.includes(bad) && !/Maya|Bea\b/.test(r.text);
    check(`${label}: generic page, no personalisation or other prospect's data`, ok, `${r.status}`);
  }
  const ev0 = (await L.state()).events.length; const in0 = (await L.state()).interactions.length;
  // ---------------------------------------------------------------- ingestion
  const batch = (extra = {}) => ({ session: 'sess07abcdef', events: [{ kind: 'view', eventId: `ev${Date.now().toString(36)}a1` }], ...extra });
  await post(`/api/landing-pages/${P_DRAFT}/events`, batch(), ip(4)); await post(`/api/landing-pages/${P_DRAFT}/events`, { kind: 'view' }, ip(4));
  await post('/api/landing-pages/t07NoSuchPage1/events', batch(), ip(4)); await post(`/api/landing-pages/${P_DRAFT}/heat`, { session: 'sess07abcdef', events: [{ t: 'click', x: 1, y: 2 }] }, ip(4));
  let st = await L.state();
  check('events and heat for an unpublished or unknown page are not stored', st.events.length === ev0 && st.interactions.length === in0, `${st.events.length - ev0}/${st.interactions.length - in0}`);
  const bads = [['malformed JSON', null, 'not json'], ['array body', null, '[1]'], ['oversized single event', { kind: 'view', pad: 'x'.repeat(2500) }], ['oversized batch', batch({ pad: 'x'.repeat(13000) })], ['unknown kind', { kind: 'hack' }], ['forged lead', { kind: 'lead' }], ['bad session', { session: 'bad session', events: [{ kind: 'view' }] }], ['server-only kinds', { session: 'sess07abcdef', events: [{ kind: 'booking_confirmed' }, { kind: 'purchase_confirmed' }, { kind: 'lead' }] }]];
  for (const [label, body, raw] of bads) { const r = await post(`/api/landing-pages/${P_LIVE}/events`, body, ip(5), raw); check(`ingestion rejects ${label} (400)`, r.status === 400, `${r.status}`); }
  const okr = await post(`/api/landing-pages/${P_LIVE}/events`, batch({ contactId: 't07MadeUpContact' }), ip(6));
  st = await L.state(); const stored = st.interactions.filter((r) => r.page_id === P_LIVE);
  check('a live page accepts a good batch, and a made-up contact id is stored as no contact', okr.status === 200 && stored.length >= 1 && stored.every((r) => r.contact_id !== 't07MadeUpContact'), `${okr.status} ${stored.map((r) => r.contact_id).join(',')}`);
  const same = ip(9); const codes = [];
  for (let i = 0; i < 95; i += 1) codes.push((await post(`/api/landing-pages/${P_LIVE}/events`, { kind: 'view' }, same)).status);
  check('an event flood from one address is rate limited (429 after 90 a minute)', codes.includes(429) && codes.filter((c) => c === 200).length <= 90, `${codes.filter((c) => c === 200).length} ok, 429 seen: ${codes.includes(429)}`);
  const lead = await post(`/api/landing-pages/${P_DRAFT}/lead`, { data: { EMAIL: 'x@example.com' } }, ip(10));
  check('a lead for an unpublished page is refused (404) and stored nowhere', lead.status === 404 && !(await L.state()).leads.some((l) => l.page_id === P_DRAFT), `${lead.status}`);
  process.exit(R.save() ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
