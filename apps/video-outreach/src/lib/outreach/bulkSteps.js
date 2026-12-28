// apps/video-outreach/src/lib/outreach/bulkSteps.js
//
// What the bulk run does for ONE prospect. Only local, deterministic steps; nothing is sent, published or paid for:
//   1. script + message drafts: built from approved facts by research/scriptPrep.js and research/messagePack.js (plain text, no AI) and checked for
//      [add: ...] gaps. Only counts are kept (draft.prepared[id]); the text itself is made again on screen.
//   2. thumbnail (optional): the studio's own picture-layout renderer, drawn in this browser and uploaded like any picture (`thumbnail` is passed in).
//   3. personal page (optional): asks the host to make a DRAFT page through Video Pages (personalPage.js). It never publishes.
// No voice, lip-sync, AI writing or video generation is reachable from here: the worker only calls what it is given.
import { prepareScript, hasGaps } from './research/scriptPrep.js';
import { buildMessages } from './research/messagePack.js';

const clip = (v, n = 160) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

/**
 * @param {{ getDraft:()=>object, recOf:(c:object)=>object|null, profileOf:(rec:object|null)=>object|null, makePage?:(c:object)=>Promise<{ok:boolean,reason?:string}>, thumbnail?:(link:object, contact:object)=>Promise<object|null>, persist:()=>void, now?:()=>number,
 *   options:()=>{ thumbnails:boolean, pages:boolean } }} d
 * @returns {(id:string, ctx?:object)=>Promise<string>} a worker for bulkCampaign.runChunks; resolves to a short note
 */
export function makeBulkWorker({ getDraft, recOf, profileOf, makePage = null, thumbnail = null, persist = () => {}, now = Date.now, options = () => ({ thumbnails: false, pages: false }) }) {
  return async function worker(id) {
    const draft = getDraft();
    const contact = (draft.contacts || []).find((c) => String(c.id) === String(id));
    if (!contact) throw new Error('This prospect is no longer in the campaign');
    const opt = options();
    const link = (draft.campaign?.links || []).find((l) => String(l.contactId) === String(id)) || null;
    const rec = recOf(contact); let profile = null; try { profile = profileOf(rec); } catch { profile = null; }
    const sender = { ctaLabel: draft.cta?.label, ctaUrl: draft.cta?.url };
    const notes = [];

    // 1. script and message drafts (deterministic text, checked for gaps)
    const script = prepareScript({ contact, rec, profile, sender, now: now() });
    const messages = buildMessages({ contact, rec, profile, sender, link: link?.link || '{{link}}', now: now() });
    draft.prepared = { ...(draft.prepared || {}), [String(id)]: { at: new Date(now()).toISOString(), scriptGaps: hasGaps(script) ? 1 : 0, messages: messages.length, messageGaps: messages.filter((m) => hasGaps(m)).length } };
    if (hasGaps(script)) notes.push('script has gaps');

    // 2. thumbnail
    if (opt.thumbnails) {
      if (!link) notes.push('thumbnail skipped: no link yet');
      else if (!draft.video?.url) notes.push('thumbnail skipped: no video');
      else if (link.thumbnailUrl) notes.push('thumbnail already made');
      else if (typeof thumbnail !== 'function') notes.push('thumbnail skipped: not available here');
      else {
        const made = await thumbnail(link, contact);
        if (!made?.thumbnailUrl) throw new Error('The thumbnail could not be made');
        const links = draft.campaign.links; const at = links.findIndex((l) => String(l.contactId) === String(id));
        if (at >= 0) links[at] = { ...links[at], ...made };
        notes.push('thumbnail made');
      }
    }

    // 3. personal page (a draft; the host never publishes)
    if (opt.pages) {
      if (typeof makePage !== 'function') throw new Error('Page: personal pages are not available here');
      const done = await makePage(contact);
      if (!done.ok) throw new Error(`Page: ${done.reason}`);
      notes.push('draft page made');
    }
    persist();
    return clip(notes.join('; '), 200);
  };
}
