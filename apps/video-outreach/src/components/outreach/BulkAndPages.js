// apps/video-outreach/src/components/outreach/BulkAndPages.js
//
// Connects the pure modules to the studio's cards (small, so OutreachStudio.js only needs a few lines):
//   personal pages   one button per prospect  -> personalPage.js -> the host's Video Pages tools (never publishes)
//   bulk run         Start / Continue / Cancel / Retry failed / next stage / resume after reload -> bulkDriver.js -> bulkSteps.js
//   visit events     scroll depth and booking clicks, only when the host can read them; otherwise the card says "not available yet"
// Nothing here sends a message, publishes a page or starts paid generation.
import { createPageMaker } from '../../lib/outreach/personalPage.js';
import { createBulkDriver } from '../../lib/outreach/bulkDriver.js';
import { makeBulkWorker } from '../../lib/outreach/bulkSteps.js';
import { hostCreatePersonalPage, hostPageInteractions } from '../../lib/outreach/hostBridge.js';
import { renderPersonalPagesCard } from './PersonalPages.js';
import { createPageReviewGlue } from './PageReviewGlue.js';

/**
 * @param {{ getDraft:()=>object, persist:()=>void, rerender:()=>void, research:{runner:{profileOf:Function}}, review:{factsStatusOf:Function, factsHintOf?:Function},
 *   userId:()=>string|null, thumbnail?:(link:object, contact:object)=>Promise<object|null>, win?:object, storage?:Storage }} d
 */
export function createInsightsGlue({ getDraft, persist, rerender, research, review, userId, thumbnail = null, win = globalThis.window, storage = globalThis.localStorage }) {
  const ui = { messages: {}, busy: new Set(), showAll: false, options: { thumbnails: true, pages: false }, interactions: { status: 'idle', events: [], reason: '' } };
  const recOf = (c) => getDraft().research?.[String(c.id)] || null;
  const maker = createPageMaker({ getDraft, recOf, profileOf: (rec) => research.runner.profileOf(rec), factsStatusOf: (c) => review.factsStatusOf(c), host: () => hostCreatePersonalPage(win), persist });
  const pagesReason = () => (hostCreatePersonalPage(win) ? '' : 'the Video Pages tools are not available here, so no pages can be made.');
  const nameOf = (id) => { const c = (getDraft().contacts || []).find((x) => String(x.id) === String(id)); return c ? [c.firstName, c.lastName].filter(Boolean).join(' ') || c.company || String(id) : String(id); };

  const worker = makeBulkWorker({ getDraft, recOf, profileOf: (rec) => research.runner.profileOf(rec), makePage: maker.make, thumbnail, persist, options: () => ({ thumbnails: ui.options.thumbnails, pages: ui.options.pages && !pagesReason() }) });
  const driver = createBulkDriver({
    storage, ownerId: userId, campaignId: () => { const d = getDraft(); return d.campaign?.id || d.reviewKey || 'draft'; },
    listIds: () => (getDraft().contacts || []).map((c) => String(c.id)), worker, onChange: rerender,
  });

  // The review table and its one explicit Publish button (VO-10 slice C): PageReviewGlue.js. Made first: "Update personal page" below uses its link hold.
  let pageReview = null;

  async function createPage(c) {
    const id = String(c.id); if (ui.busy.has(id)) return;
    ui.busy.add(id); delete ui.messages[id]; rerender();
    try {
      const r = await maker.make(c);
      ui.messages[id] = r.ok
        ? { ok: true, text: `Draft page saved. It is not published. ${r.transfer.included.length ? `Includes: ${r.transfer.included.join(', ')}.` : ''}${r.transfer.omitted.length ? ` Left out: ${r.transfer.omitted.map((o) => `${o.what} (${o.why})`).join('; ')}.` : ''}` }
        : { ok: false, text: r.reason };
      // Fail closed (VO-10 gap fix): on a live campaign page this prospect's new or updated link is switched off until a person ticks its page in the review table
      // (an update with the same facts and thumbnail keeps its tick, so that link stays on). The same hold the bulk "Make draft pages" run uses.
      if (r.ok && pageReview) {
        const held = await pageReview.holdIfLive();
        if (held.ok === false) ui.messages[id] = { ok: false, text: `${ui.messages[id].text} ${held.text.replace(', so nothing was published', '. This prospect\u2019s link may still be open, so switch it off in Video Pages or try again')}` };
        else if (!held.skipped && getDraft().linksHeld?.[r.page.contactId]) ui.messages[id] = { ok: true, text: `${ui.messages[id].text} Its personal link stays switched off (visitors see the generic page) until you tick this page in the review table.` };
      }
    } catch (err) { ui.messages[id] = { ok: false, text: String(err?.message || 'The page could not be made').slice(0, 200) }; }
    ui.busy.delete(id); rerender();
  }

  pageReview = createPageReviewGlue({ getDraft, persist, rerender, driver, setPagesOption: () => { ui.options = { ...ui.options, pages: true }; }, pagesReason, win });

  async function loadInteractions(pageIds) {
    const host = hostPageInteractions(win);
    if (!host) { ui.interactions = { status: 'unavailable', events: [], reason: 'this version of the app has no way to read page visit events.' }; rerender(); return; }
    ui.interactions = { ...ui.interactions, status: 'loading' }; rerender();
    try {
      const answers = await Promise.all(pageIds.map((id) => host(id, 30)));
      if (answers.length && answers.every((a) => a && a.available === false)) ui.interactions = { status: 'unavailable', events: [], reason: 'page visit events are not being stored yet (the events table is not set up).' };
      else ui.interactions = { status: 'ready', events: answers.flatMap((a) => (Array.isArray(a?.rows) ? a.rows : [])), reason: '' };
    } catch { ui.interactions = { status: 'unavailable', events: [], reason: 'the visit events could not be read right now. Try again later.' }; }
    rerender();
  }

  return {
    driver,
    pagesCard: () => renderPersonalPagesCard({ contacts: getDraft().contacts || [], available: !pagesReason(), unavailableReason: pagesReason() && `Personal pages are not available: ${pagesReason()}`, factsStatusOf: (c) => review.factsStatusOf(c), factsHintOf: (c) => review.factsHintOf?.(c), busy: ui.busy, messages: ui.messages, create: createPage, showAll: ui.showAll, setShowAll: () => { ui.showAll = true; rerender(); } }),
    /** The review and share card (slice C). `downloadText(name, text)` is the studio's own download helper. */
    pageReviewCard: pageReview.card,
    /** Extra options for renderBulkCard. */
    bulk: () => ({ snapshot: driver.snapshot(), actions: { start: (stage) => driver.start(stage), continueRun: () => driver.continueRun(), cancel: () => driver.cancel(), retry: () => driver.retry(), raise: () => driver.raise() }, options: ui.options, setOption: (k, on) => { ui.options = { ...ui.options, [k]: !!on }; rerender(); }, pagesReason: pagesReason(), nameOf }),
    /** Extra options for renderEngagementCard. */
    interactions: () => ({ interactions: ui.interactions.status === 'idle' && !hostPageInteractions(win) ? { status: 'unavailable', events: [], reason: 'this version of the app has no way to read page visit events.' } : ui.interactions, loadInteractions }),
    destroy: () => driver.destroy(),
  };
}
