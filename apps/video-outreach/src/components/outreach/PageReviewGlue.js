// apps/video-outreach/src/components/outreach/PageReviewGlue.js
//
// Wires the review table (PageReview.js) to the draft, the bulk driver and the host. The only door that can make a page live is the table's Publish button:
// it asks the host to publish the campaign's master page after a confirm, and only for the pages a person ticked. Nothing here runs on its own, sends or mails.
import { hostPersonalPagesLive } from '../../lib/outreach/hostBridge.js';
import { stageLimit } from '../../lib/outreach/bulkCampaign.js';
import { setApproval, markPublished } from '../../lib/outreach/pageShare.js';
import { renderPageReviewCard } from './PageReview.js';

/** @param {{ getDraft:()=>object, persist:()=>void, rerender:()=>void, driver:{snapshot:Function,start:Function}, setPagesOption:()=>void, pagesReason:()=>string, win?:object, now?:()=>number }} d */
export function createPageReviewGlue({ getDraft, persist, rerender, driver, setPagesOption, pagesReason, win = globalThis.window, now = Date.now }) {
  const ui = { message: null, busy: false, showAll: false };
  const approve = (ids, on) => {
    const d = getDraft(); const r = setApproval(d, ids, on, { now: now() });
    d.contacts = r.contacts; d.pageReview = r.pageReview; persist(); rerender();
  };
  const masterId = () => { const d = getDraft(); return d.personalPages?.masterPageId || d.hostPage?.id || ''; };
  const publishReason = () => (!hostPersonalPagesLive(win) ? 'publishing is not available here. Open the page in Video Pages to publish it.' : !masterId() ? 'make a draft page first.' : '');
  async function publish() {
    if (ui.busy || publishReason()) return;
    ui.busy = true; ui.message = null; rerender();
    try {
      const r = await hostPersonalPagesLive(win)(masterId());
      if (r?.published) {
        const d = getDraft(); const m = markPublished(d); d.contacts = m.contacts;
        if (d.hostPage) d.hostPage = { ...d.hostPage, published: true };
        persist();
        ui.message = { ok: true, text: `Published. ${m.published} approved page${m.published === 1 ? ' is' : 's are'} live. Links you shared before keep working.` };
      } else ui.message = { ok: false, text: `The page could not be published yet and stays a draft.${r?.blocked?.length ? ` Fix first: ${r.blocked.join('; ')}.` : ' Open it in Video Pages to see why.'}` };
    } catch (err) { ui.message = { ok: false, text: String(err?.message || 'The page could not be published').slice(0, 200) }; }
    ui.busy = false; rerender();
  }
  // Runs the existing bulk step that makes a draft page for each prospect (bulkSteps.js: approved facts only, never publishes).
  const makeDrafts = () => {
    if (driver.snapshot().running) return;
    setPagesOption(); driver.start(stageLimit((getDraft().contacts || []).length));
  };
  return {
    card: ({ downloadText }) => renderPageReviewCard({
      draft: getDraft(), available: !pagesReason(), unavailableReason: pagesReason() && `Draft pages are not available: ${pagesReason()}`, publishAvailable: !publishReason(), publishReason: publishReason(),
      message: ui.message, busy: ui.busy || driver.snapshot().running, approve, makeDrafts, publish, downloadText,
      showAll: ui.showAll, setShowAll: () => { ui.showAll = true; rerender(); },
    }),
    approve, publish, makeDrafts,
  };
}
