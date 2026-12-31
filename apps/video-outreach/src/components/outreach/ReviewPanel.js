// apps/video-outreach/src/components/outreach/ReviewPanel.js
//
// Prospect business review on the Prospects step: a duplicate-business notice (merge / skip / keep, never blocking), "saved profile" and
// approval chips on each prospect row, and the Review card where facts, assets, script, thumbnail, message and page are approved per prospect or
// for the whole campaign. Approvals are tied to the research profile revision (a refresh makes them "needs review" again, nothing is lost) and are
// kept on this device (IndexedDB) and, when the account store exists, synced to the account. Nothing here sends, generates or publishes anything.
//
// The rules live in lib/outreach/review/*.js (pure, tested); this file only draws them with the studio's own helpers.
import { KINDS, KIND_LABELS, STATUS_LABELS, approve, override, revoke, approveMany, statuses, staleKinds, isReady, summarize, contextFor, dropRecords } from '../../lib/outreach/review/approvals.js';
import { findDuplicates, mergeProspects, skipProspects, describeDuplicate } from '../../lib/outreach/review/dedupe.js';
import { businessKey, contactKey, labelOf } from '../../lib/outreach/review/business.js';
import { recordBusiness, seedFromBusiness, knownFromRegistry, knownFromLibrary } from '../../lib/outreach/review/registry.js';
import { savedFor, hostGetters } from '../../lib/outreach/review/savedBusiness.js';
import { createReviewSync, emptyState, STATUS, statusText } from '../../lib/outreach/review/sync.js';
import { createUnifiedRemote } from '../../lib/outreach/review/unifiedRemote.js';
import { mergeAll, rebaseAfterSync } from '../../lib/outreach/review/merge.js';
import { approvalTrail } from '../../lib/outreach/review/trail.js';
import { approveFactsFromResearch } from '../../lib/outreach/review/researchFacts.js';

const TONE = { needs_review: 'border-amber-300/40 text-amber-200', approved: 'border-emerald-400/50 text-emerald-300', exception: 'border-red-400/50 text-red-300', overridden: 'border-sky-400/50 text-sky-300' };
const ROWS = 100;
const SYNC_DELAY_MS = 1500;
const INITIAL_SYNC_MS = 5000; // the longest the first account sync may hold back the automatic approvals

/**
 * @param {{ getDraft:()=>object, persist:()=>void, rerender:()=>void, ui:{el,button,card,field,textInput}, research:object,
 *           helpers:{ siteKey:Function, fillTemplate:Function, contactValues:Function, emailFor:Function, listLibrary:Function, libraryDraft:Function },
 *           userId:()=>string|null, getDb:()=>Promise<object>, sync?:object }} ctx
 */
export function createReviewPanel({ getDraft, persist, rerender, ui, research, helpers, userId, getDb, sync = null }) {
  const { el, button, card } = ui;
  const draft = () => getDraft();
  const store = sync || createReviewSync({ userId, remote: createUnifiedRemote(getDb, userId) });
  const st = { loaded: '', businesses: {}, bsynced: {}, synced: {}, status: STATUS.local, conflicts: {}, library: null, timer: null, busy: false, showAll: false, ready: false };
  let loadP = null; let inflight = null; let again = false; let factsTurn = false;
  const reviews = () => draft().reviews || {};
  const setReviews = (next) => { draft().reviews = next; changed(); };

  const campaignKey = () => { const d = draft(); if (d.campaign?.id) return String(d.campaign.id); if (!d.reviewKey) { d.reviewKey = `draft-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`; } return d.reviewKey; };
  const recOf = (c) => draft().research?.[String(c.id)];
  const ctxOfNow = (c) => {
    const d = draft(); const rec = recOf(c); const profile = rec ? research.runner.profileOf(rec) : null; const link = (d.campaign?.links || []).find((l) => String(l.contactId) === String(c.id));
    const key = helpers.siteKey(c.website); const logo = research.approvedLogoFor?.(c) || (key && d.siteLogos?.[key]) || profile?.brand?.logos?.[0]?.value || '';
    const bg = c.backgroundImage || rec?.selectedBackground || (key && d.siteShots?.[key]) || '';
    return contextFor({ researchRec: rec, profile, hasLogo: !!logo, hasBackground: !!bg, assetUrls: [logo, typeof bg === 'string' ? bg : JSON.stringify(bg || '')],
      scriptText: helpers.fillTemplate(d.greeting, helpers.contactValues(c), d.fallbacks), messageText: helpers.emailFor({ email: d.email, fallbacks: d.fallbacks, contact: c, link: link?.link || '' }).text,
      thumbnailUrl: link?.thumbnailUrl || '', pageUrl: link?.pageLink || '' });
  };
  // One studio render reads every prospect's context twice (the chip on the prospect row, then the Review card), and each read builds the script and the
  // email text, so a render did the same work twice per prospect (VO-10 gap fix, the slow approval step). The studio calls beginRender() at the start of a
  // render; the result is shared only until this card has been drawn (or the turn ends). Without beginRender (any other caller) nothing is remembered.
  let turn = null;
  const beginRender = () => { turn = new Map(); queueMicrotask(() => { turn = null; }); };
  const ctxOf = (c) => {
    if (!turn) return ctxOfNow(c);
    const k = String(c.id);
    if (!turn.has(k)) turn.set(k, ctxOfNow(c));
    return turn.get(k);
  };
  const rowsOf = () => (draft().contacts || []).map((c) => ({ c, ck: contactKey(c), bk: businessKey(c), ctx: ctxOf(c) }));

  // ---- keep the registry, the device copy and the account store in step -------------------------------------------------------------------
  function scheduleSync() {
    clearTimeout(st.timer);
    st.timer = setTimeout(() => { flush().catch(() => {}); }, SYNC_DELAY_MS);
  }
  function changed() {
    persist();
    scheduleSync();
    rerender();
  }
  /**
   * What the owner approved or typed in Research counts as their approval of the prospect's Business facts (see review/researchFacts.js). Runs while drawing and when the
   * page maker asks, so it never redraws by itself: it only saves and syncs what it changed. Cheap for the usual prospect: no Research decisions, nothing to look at.
   */
  function approveFactsFromResearchFor(contacts) {
    // Not before the saved reviews (this device and the account) have been merged in: an approval made on a stale copy would clash with the one from another device.
    if (!st.ready) return false;
    let next = reviews(); let any = false;
    for (const c of contacts) {
      const rec = recOf(c); if (!rec) continue;
      const profile = research.runner.profileOf(rec);
      const r = approveFactsFromResearch(next, contactKey(c), contextFor({ researchRec: rec, profile }).facts, rec, { businessKey: businessKey(c) });
      if (r.changed) { next = r.reviews; any = true; }
    }
    if (any) { draft().reviews = next; persist(); scheduleSync(); }
    return any;
  }
  /** All prospects once per turn (one save and one sync, however many rows ask: the Personal pages card asks once per row). */
  function approveFactsOnce({ force = false } = {}) {
    if (factsTurn && !force) return false;
    factsTurn = true; queueMicrotask(() => { factsTurn = false; });
    return approveFactsFromResearchFor(draft().contacts || []);
  }
  /** Waits for the first load, then runs one save + sync at a time; a request made meanwhile runs once more afterwards (never two at once). */
  async function flush() {
    if (loadP) await loadP;
    return runFlush();
  }
  function runFlush() {
    if (inflight) { again = true; return inflight; }
    inflight = (async () => { try { do { again = false; await flushOnce(); } while (again); } finally { inflight = null; } })();
    return inflight;
  }
  async function flushOnce() {
    const key = campaignKey(); const d = draft();
    let biz = st.businesses;
    for (const c of d.contacts || []) biz = recordBusiness(biz, c, recOf(c), { campaignKey: key, campaignName: d.name });
    st.businesses = biz;
    const sent = d.reviews; // what this run sends (compared afterwards to see whether anything changed meanwhile)
    const prevSynced = st.synced;
    const state = { records: reviews(), synced: st.synced, businesses: biz, bsynced: st.bsynced };
    await store.save(key, state);
    const r = await store.sync(key, state);
    st.status = r.status; st.conflicts = r.conflicts; st.businesses = r.state.businesses; st.bsynced = r.state.bsynced;
    if (d.reviews !== sent) {
      // The owner changed something while the sync ran: keep their newer edits AND everything the sync brought in (another device's approvals), and only then adopt the
      // synced revisions, so the next push is worked out against what has really been merged. The extra round saves and pushes the result.
      const b = rebaseAfterSync(sent, d.reviews || {}, r.state.records, r.state.synced, prevSynced);
      d.reviews = b.records; st.synced = b.synced; persist(); again = true;
    } else {
      st.synced = r.state.synced;
      if (JSON.stringify(r.state.records) !== JSON.stringify(reviews())) { d.reviews = r.state.records; persist(); }
    }
    rerender();
  }
  /** Once per account and campaign: read the device copy, merge it with the draft, then try the account store. */
  function ensureLoaded() {
    const tag = `${userId() || ''}|${campaignKey()}`;
    if (st.loaded === tag) return; st.loaded = tag; st.ready = false;
    const stale = () => st.loaded !== tag || `${userId() || ''}|${campaignKey()}` !== tag;
    const mine = (async () => {
      const local = await store.load(campaignKey());
      if (stale()) { if (st.loaded === tag) st.loaded = ''; return; } // the account or campaign changed meanwhile: this stale read writes nothing
      const m = mergeAll(reviews(), local.records, local.synced);
      draft().reviews = m.merged; st.synced = local.synced; st.businesses = local.businesses; st.bsynced = local.bsynced;
      st.library = null; st.status = userId() ? st.status : STATUS.signedOut;
      // First try the account (save + sync), so the reviews it holds are merged in BEFORE any automatic approval. Settled outcomes (success, offline, signed out, an error)
      // go on to the approval pass at once. INITIAL_SYNC_MS only decides when this load stops holding the card back: a pull still in flight at that point is NOT raced by an
      // automatic approval (it could return a revocation from another device). The same pull is waited for (no second request) and the approval pass runs once when it settles.
      // If it never settles there is no automatic approval; the owner can still approve in the Review card.
      const attempt = runFlush().catch(() => {});
      let timer; const timedOut = await Promise.race([attempt.then(() => false), new Promise((r) => { timer = setTimeout(() => r(true), INITIAL_SYNC_MS); })]); clearTimeout(timer);
      if (stale()) return;
      const approvePass = async () => {
        if (stale()) return;
        st.ready = true; approveFactsFromResearchFor(draft().contacts || []); // the automatic approvals wait for this point, then the flush below saves, syncs and redraws
        await runFlush();
      };
      if (!timedOut) { await approvePass(); return; }
      rerender(); // the card is usable now; the approval pass follows the pending pull
      attempt.then(approvePass).catch(() => { if (st.loaded === tag) { st.ready = true; st.status = STATUS.error; } rerender(); });
    })().catch(() => { if (st.loaded === tag) { st.ready = true; st.status = STATUS.error; } rerender(); });
    loadP = mine;
  }
  const library = () => {
    if (!st.library) { try { st.library = knownFromLibrary(helpers.listLibrary().map((e) => ({ id: e.id, name: e.name, contacts: helpers.libraryDraft(e.id)?.contacts || [] })), { exceptCampaignId: draft().campaign?.id || '' }); } catch { st.library = []; } }
    return st.library;
  };

  // ---- duplicates -------------------------------------------------------------------------------------------------------------------------
  // Remembered while the list, the dismissed notices and the registry are unchanged (rows ask for it once each; 500 prospects must stay quick).
  let dupMemo = null;
  const dupGroups = () => {
    const contacts = draft().contacts || []; const dismissed = draft().dupDismissed || [];
    const sig = `${contacts.map((c) => `${c.id}\u0001${c.website || ''}\u0001${c.company || ''}\u0001${c.address || ''}`).join('\u0002')}|${dismissed.join(',')}|${Object.keys(st.businesses).length}|${campaignKey()}`;
    if (dupMemo?.sig === sig && dupMemo.biz === st.businesses) return dupMemo.groups;
    const groups = findDuplicates({ contacts, known: [...library(), ...knownFromRegistry(st.businesses, { exceptCampaignKey: campaignKey() })], dismissed });
    dupMemo = { sig, biz: st.businesses, groups }; return groups;
  };
  // Saved-profile lookups read the host's saved clients; once per couple of seconds is plenty for the chips.
  let savedMemo = null;
  const savedMap = () => {
    const contacts = draft().contacts || []; const sig = contacts.map((c) => `${c.id}\u0001${c.website || ''}`).join('\u0002');
    if (savedMemo && savedMemo.sig === sig && Date.now() - savedMemo.at < 2000) return savedMemo.map;
    const g = hostGetters(); const map = g ? savedFor(contacts, (host) => g.one(`https://${host}`)) : {};
    savedMemo = { sig, at: Date.now(), map }; return map;
  };
  /** Same clean-up as the Remove button: research, selection, review records and the generated campaign of the removed prospects. */
  const removeFromCampaign = (removedIds, before) => {
    const d = draft(); const gone = new Set(removedIds.map(String));
    for (const id of gone) { if (d.research) delete d.research[String(id)]; research.selected.delete(String(id)); }
    d.campaign = null; setReviews(dropRecords(reviews(), before.filter((c) => gone.has(String(c.id))).map(contactKey)));
  };
  function duplicateNotice() {
    const d = draft(); const open = dupGroups().filter((g) => !g.dismissed); if (!open.length) return null;
    const box = el('div', 'rounded-xl border border-amber-300/30 bg-amber-300/5 p-3 flex flex-col gap-2 text-xs'); box.setAttribute('data-outreach-duplicates', '');
    box.appendChild(el('p', 'font-bold text-amber-100', `${open.length} business${open.length === 1 ? '' : 'es'} may be in your lists twice`));
    box.appendChild(el('p', 'text-white/55', 'This does not stop you. Two people at one business is fine; merge or skip only if you meant one prospect.'));
    for (const g of open.slice(0, 5)) {
      const row = el('div', 'flex flex-col gap-1 border-t border-white/5 pt-2'); row.appendChild(el('p', 'text-white/80', describeDuplicate(g, d.contacts || [])));
      const btns = el('div', 'flex flex-wrap gap-2');
      if (g.within.length > 1) { const m = button('Merge into one', { small: true }); m.setAttribute('data-outreach-dup-merge', g.key); m.addEventListener('click', () => { const before = d.contacts; const r = mergeProspects(before, g.within); d.contacts = r.contacts; removeFromCampaign(r.removedIds, before); }); btns.appendChild(m); }
      const skipIds = g.within.length > 1 ? g.within.slice(1) : g.ids;
      const s = button(g.within.length > 1 ? 'Skip the extra ones' : 'Skip this prospect', { small: true }); s.setAttribute('data-outreach-dup-skip', g.key);
      s.addEventListener('click', () => { const before = d.contacts; const r = skipProspects(before, skipIds); d.contacts = r.contacts; removeFromCampaign(r.removedIds, before); });
      const keep = button(g.within.length > 1 ? 'Keep both' : 'Keep anyway', { small: true }); keep.setAttribute('data-outreach-dup-keep', g.key);
      keep.addEventListener('click', () => { d.dupDismissed = [...new Set([...(d.dupDismissed || []), g.key])]; setReviews(reviews()); });
      btns.append(s, keep); row.appendChild(btns); box.appendChild(row);
    }
    if (open.length > 5) box.appendChild(el('p', 'text-white/45', `...and ${open.length - 5} more`));
    return box;
  }

  // ---- row chips on the prospect list -----------------------------------------------------------------------------------------------------
  const chip = (text, tone) => el('span', `rounded-full border px-2 py-0.5 text-[10px] font-semibold ${tone || 'border-white/15 text-white/60'}`, text);
  function rowBadges(c) {
    const wrap = el('div', 'flex flex-wrap gap-1 mt-1'); wrap.setAttribute('data-outreach-review-badges', String(c.id));
    const saved = savedMap()[String(c.id)];
    if (saved) { const k = chip('Saved profile', 'border-emerald-400/40 text-emerald-300'); k.title = saved.stale ? 'A saved profile for this website exists, but it may be out of date.' : 'This website is already saved: it is not read again for a Quick research.'; wrap.appendChild(k); }
    const bk = businessKey(c); const dup = dupGroups().find((g) => g.key === bk && !g.dismissed && g.ids.includes(String(c.id)));
    if (dup) wrap.appendChild(chip('Duplicate business', 'border-amber-300/40 text-amber-200'));
    const s = statuses(reviews(), contactKey(c), ctxOf(c)); const n = KINDS.filter((k) => s[k] === 'approved' || s[k] === 'overridden').length;
    if (recOf(c) || n) wrap.appendChild(chip(`${n}/${KINDS.length} reviewed`, isReady(s) ? TONE.approved : ''));
    return wrap.childNodes.length ? wrap : null;
  }

  // ---- the Review card --------------------------------------------------------------------------------------------------------------------
  function toggle(row, kind) {
    const status = statuses(reviews(), row.ck, row.ctx)[kind]; const base = { businessKey: row.bk };
    if (status === 'needs_review') { const r = approve(reviews(), row.ck, kind, row.ctx[kind], base); if (r.ok) setReviews(r.reviews); }
    else if (status === 'approved' || status === 'overridden') setReviews(revoke(reviews(), row.ck, kind));
    else { const why = window.prompt(`${KIND_LABELS[kind]} is missing for ${labelOf(row.c)}. Go ahead without it? Say why (kept with the approval):`, ''); if (why !== null) { const r = override(reviews(), row.ck, kind, row.ctx[kind], { ...base, reason: why }); if (r.ok) setReviews(r.reviews); else window.alert(`Not saved: ${r.reason}.`); } }
  }
  /** The compact approval trail of one prospect (what was approved / rejected / taken back, when, which research revision, the note, where a value came from). */
  function trailBox(row) {
    const groups = approvalTrail({ record: reviews()[row.ck], rec: recOf(row.c) });
    if (!groups.length) return null;
    const box = el('details', 'pb-2 text-[11px] text-white/60'); box.setAttribute('data-outreach-review-trail', String(row.c.id));
    box.appendChild(el('summary', 'cursor-pointer text-white/70', `Approval history (${groups.reduce((n, g) => n + g.entries.length, 0)})`));
    for (const g of groups) {
      const ul = el('ul', 'ml-4 list-disc'); ul.setAttribute('data-outreach-review-trail-field', g.key);
      ul.appendChild(el('li', 'list-none -ml-4 font-semibold text-white/75', g.label));
      for (const line of g.lines) ul.appendChild(el('li', '', line));
      box.appendChild(ul);
    }
    return box;
  }
  function render() {
    try { return renderCard(); } finally { turn = null; }
  }
  function renderCard() {
    ensureLoaded();
    approveFactsOnce({ force: true }); // the card always looks again; the per-row status lookups after it in this turn do not
    const d = draft(); const root = card('Review and approve', 'Check what each prospect will get before you generate. Click an item to approve it, click again to take it back. Missing items ask you why before you go ahead.');
    root.setAttribute('data-outreach-review', '');
    const rows = rowsOf(); if (!rows.length) return root;
    const sum = summarize(reviews(), rows.map((r) => ({ ck: r.ck, ctx: r.ctx })));
    root.appendChild(el('p', 'text-xs text-white/70', `${sum.ready} of ${sum.prospects} prospects fully reviewed · ${sum.total.approved} approved · ${sum.total.needs_review} need review · ${sum.total.exception} missing · ${sum.total.overridden} overridden`));
    const sy = el('p', `text-xs ${st.status === STATUS.synced ? 'text-white/50' : 'text-amber-200'}`, statusText(st.status)); sy.setAttribute('data-outreach-review-sync', st.status); root.appendChild(sy);
    const conflictKeys = Object.keys(st.conflicts || {});
    if (conflictKeys.length) root.appendChild(el('p', 'text-xs text-amber-200', `${conflictKeys.length} prospect${conflictKeys.length === 1 ? ' was' : 's were'} changed on another device at the same time. Those items are back to "needs review".`));
    const stale = rows.filter((r) => staleKinds(reviews(), r.ck, r.ctx).length);
    if (stale.length) root.appendChild(el('p', 'text-xs text-amber-200', `${stale.length} prospect${stale.length === 1 ? '' : 's'} need a second look: their research was refreshed or the text changed after you approved. Your earlier approvals are kept below as "needs review".`));
    const bar = el('div', 'flex flex-wrap gap-2');
    const targets = rows.map((r) => ({ ck: r.ck, businessKey: r.bk, ctx: r.ctx }));
    const all = button('Approve everything that is there', { primary: true, small: true }); all.setAttribute('data-outreach-review-approve-all', '');
    all.addEventListener('click', () => { const r = approveMany(reviews(), targets, KINDS); setReviews(r.reviews); });
    bar.appendChild(all);
    for (const k of KINDS) { const b = button(`Approve all ${KIND_LABELS[k].toLowerCase()}`, { small: true }); b.addEventListener('click', () => setReviews(approveMany(reviews(), targets, [k]).reviews)); bar.appendChild(b); }
    if (st.status !== STATUS.synced) { const rt = button('Try syncing again', { small: true }); rt.addEventListener('click', () => { store.retry(); flush().catch(() => {}); }); bar.appendChild(rt); }
    root.appendChild(bar);
    const list = el('div', 'flex flex-col divide-y divide-white/5 max-h-[420px] overflow-y-auto');
    for (const r of rows.slice(0, st.showAll ? rows.length : ROWS)) {
      const s = statuses(reviews(), r.ck, r.ctx); const line = el('div', 'flex flex-wrap items-center gap-2 py-2 text-xs'); line.setAttribute('data-outreach-review-row', String(r.c.id));
      line.appendChild(el('span', 'w-40 truncate font-semibold text-white/90', labelOf(r.c)));
      for (const k of KINDS) { const b = el('button', `rounded-full border px-2 py-0.5 text-[11px] font-semibold ${TONE[s[k]]}`, `${KIND_LABELS[k]}: ${STATUS_LABELS[s[k]]}`); b.type = 'button'; b.setAttribute('data-outreach-review-item', `${r.c.id}:${k}`); b.addEventListener('click', () => toggle(r, k)); line.appendChild(b); }
      const rec = recOf(r.c); const biz = st.businesses[r.bk];
      if (rec && biz && seedFromBusiness(rec, biz).applied.length) { const u = button('Use approved facts from before', { small: true }); u.title = 'Fill in values you already approved for this business in another campaign. Nothing you typed is replaced.'; u.addEventListener('click', () => { d.research = { ...d.research, [String(r.c.id)]: seedFromBusiness(rec, biz).rec }; setReviews(reviews()); }); line.appendChild(u); }
      list.appendChild(line);
      const trail = trailBox(r); if (trail) list.appendChild(trail);
    }
    root.appendChild(list);
    if (rows.length > ROWS && !st.showAll) { const more = button(`Show all ${rows.length}`, { small: true }); more.addEventListener('click', () => { st.showAll = true; rerender(); }); root.appendChild(more); }
    return root;
  }
  /** The review state of one prospect's business facts: needs_review | approved | exception | overridden (the personal page uses only approved ones). */
  const factsStatusOf = (c) => { ensureLoaded(); approveFactsOnce(); return statuses(reviews(), contactKey(c), ctxOf(c)).facts; };
  /** Where an owner fixes unapproved facts: 'review' when Business facts were already decided once (withdrawn, or the profile was refreshed since), where typing in Research would not bring the approval back; otherwise 'research'. */
  const factsHintOf = (c) => (reviews()[contactKey(c)]?.items?.facts ? 'review' : (recOf(c) && research.runner.profileOf(recOf(c)) ? 'research' : 'research-first'));
  return { render, beginRender, duplicateNotice, rowBadges, flush, state: st, store, factsStatusOf, factsHintOf };
}
