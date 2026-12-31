// apps/video-outreach/src/components/outreach/PageReviewGlue.js
//
// Wires the review table (PageReview.js) to the draft, the bulk driver and the host. The only door that can make a page live is the table's Publish button:
// it asks the host to publish the campaign's master page after a confirm, and only for the pages a person ticked. Nothing here runs on its own, sends or mails.
import { hostPersonalPagesLive, hostHoldPersonalLinks } from '../../lib/outreach/hostBridge.js';
import { stageLimit } from '../../lib/outreach/bulkCampaign.js';
import { setApproval, markPublished, linkPlan } from '../../lib/outreach/pageShare.js';
import { renderPageReviewCard } from './PageReview.js';

/** @param {{ getDraft:()=>object, persist:()=>void, rerender:()=>void, driver:{snapshot:Function,start:Function}, setPagesOption:()=>void, pagesReason:()=>string, win?:object, now?:()=>number }} d */
export function createPageReviewGlue({ getDraft, persist, rerender, driver, setPagesOption, pagesReason, win = globalThis.window, now = Date.now }) {
  const ui = { message: null, busy: false, showAll: false };
  const masterId = () => { const d = getDraft(); return d.personalPages?.masterPageId || d.hostPage?.id || ''; };
  // A personal link is live only when a person ticked its page. This switches every other link on the campaign page off (the page's own revoke) and a ticked one back on
  // (restore), one at a time, and stops at the first failure. { ok:false } means a link that should be off may still be on: the caller must not publish.
  async function syncLinks({ restore = true } = {}) {
    const d = getDraft(); const id = masterId(); const plan = linkPlan(d, id);
    const revoke = plan.revoke; const back = restore ? plan.restore : [];
    if (!revoke.length && !back.length) return { ok: true };
    const hold = hostHoldPersonalLinks(win);
    if (!hold) return { ok: false, text: 'Links that are not ticked cannot be switched off here, so nothing was published.' };
    let r;
    try { r = await hold(id, { revoke: revoke.map((x) => x.contactId), restore: back.map((x) => x.contactId) }); } catch (err) { r = { done: [], failed: [{ message: String(err?.message || 'failed') }] }; }
    const linksHeld = { ...(getDraft().linksHeld || {}) };
    for (const x of r?.done || []) { if (x.held) linksHeld[x.contactId] = true; else delete linksHeld[x.contactId]; }
    getDraft().linksHeld = linksHeld; persist();
    return r?.failed?.length ? { ok: false, text: `A personal link could not be switched ${revoke.length && !(r.done || []).length ? 'off' : 'on or off'} (${r.failed[0].message}), so nothing was published.` } : { ok: true };
  }
  const approve = async (ids, on) => {
    const d = getDraft(); const r = setApproval(d, ids, on, { now: now() });
    d.contacts = r.contacts; d.pageReview = r.pageReview; persist(); rerender();
    // Un-ticking a page whose campaign page is already live switches its link off at once.
    if (!on && r.changed && d.contacts.some((c) => c.page?.status === 'published')) {
      const s = await syncLinks({ restore: false });
      if (!s.ok) { ui.message = { ok: false, text: s.text.replace(', so nothing was published', '. Its link may still be open') }; rerender(); }
    }
  };
  const publishReason = () => (!hostPersonalPagesLive(win) ? 'publishing is not available here. Open the page in Video Pages to publish it.' : !masterId() ? 'make a draft page first.' : '');
  async function publish() {
    if (ui.busy || publishReason()) return;
    ui.busy = true; ui.message = null; rerender();
    try {
      // Fail closed: every link that is not ticked is switched off BEFORE the campaign page goes live.
      const s = await syncLinks();
      if (!s.ok) { ui.message = { ok: false, text: s.text }; ui.busy = false; rerender(); return; }
      const r = await hostPersonalPagesLive(win)(masterId());
      if (r?.published) {
        const d = getDraft(); const m = markPublished(d); d.contacts = m.contacts;
        if (d.hostPage) d.hostPage = { ...d.hostPage, published: true };
        persist();
        const p = linkPlan(d, masterId());
        ui.message = { ok: true, text: `Published. ${m.published} ticked page${m.published === 1 ? ' is' : 's are'} live.${p.held ? ` ${p.held} other link${p.held === 1 ? ' stays' : 's stay'} switched off.` : ''} Links you shared before keep working.` };
      } else ui.message = { ok: false, text: `The page could not be published yet and stays a draft.${r?.blocked?.length ? ` Fix first: ${r.blocked.join('; ')}.` : ' Open it in Video Pages to see why.'}` };
    } catch (err) { ui.message = { ok: false, text: String(err?.message || 'The page could not be published').slice(0, 200) }; }
    ui.busy = false; rerender();
  }
  // Runs the existing bulk step that makes a draft page for each prospect (bulkSteps.js: approved facts only, never publishes).
  // The campaign page is live (published here, or a prospect's page is marked published): a new or updated draft page must not be open on it.
  const campaignLive = () => { const d = getDraft(); return !!(d.hostPage?.published || (d.contacts || []).some((c) => c.page?.status === 'published')); };
  // Fail closed after ANY page is made or updated (bulk "Make draft pages", or the per-prospect "Update personal page"): on a live campaign page, every link whose page is
  // not ticked is switched off until a person ticks it again. { ok:false, text } = a link that should be off may still be open.
  async function holdIfLive() {
    if (!campaignLive()) return { ok: true, skipped: true };
    const s = await syncLinks({ restore: false });
    if (!s.ok) { ui.message = { ok: false, text: s.text.replace(', so nothing was published', '. Those links may still be open') }; rerender(); }
    return s;
  }
  const makeDrafts = () => {
    if (driver.snapshot().running) return;
    setPagesOption();
    // New draft pages may sit on a campaign page that is already live: their links are switched off until a person ticks them.
    return driver.start(stageLimit((getDraft().contacts || []).length)).then(() => holdIfLive());
  };
  return {
    card: ({ downloadText }) => renderPageReviewCard({
      draft: getDraft(), available: !pagesReason(), unavailableReason: pagesReason() && `Draft pages are not available: ${pagesReason()}`, publishAvailable: !publishReason(), publishReason: publishReason(),
      message: ui.message, busy: ui.busy || driver.snapshot().running, approve, makeDrafts, publish, downloadText, masterId: masterId(),
      showAll: ui.showAll, setShowAll: () => { ui.showAll = true; rerender(); },
    }),
    approve, publish, makeDrafts, holdIfLive,
  };
}
