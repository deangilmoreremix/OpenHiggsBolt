// apps/video-outreach/src/lib/outreach/personalPage.js
//
// "Create personal page" for ONE prospect. Outreach has no landing-page builder: this module only decides WHAT may go on the page (approved
// facts only) and asks the host to make it through Video Pages (see hostBridge.js). The page stays a draft; nothing here publishes, mails,
// fetches or generates anything. The host function is passed in.
//
//   approvedProfileFor(prospect, rec, profile)   the profile shape prospectPage.js reads, built ONLY from values the user approved or typed
//   planPersonalPage({...})                      { ok, reason, variant, transfer, warnings }; refuses a profile of another business
//   createPersonalPage({...})                    asks the host, returns { ok, page, masterPageId, transfer, warnings } or { ok:false, reason }
//   attachPage(contacts, prospectId, page)       the contacts with `page` set on that prospect
//   describePage(page)                           the line the studio shows for a prospect's page

import { buildProspectVariant, cleanProspectPage, attachPageLink, sameBusiness } from './prospectPage.js';
import { researchValues } from './research/personalize.js';
import { chosenItem } from './research/selectedItem.js';
import { variantFields } from './research/approvedVars.js';
import { shareImageFor } from './thumb/link.js';
import { reviewEntryAfterBuild } from './pageShare.js';

const PAGE_ID = /^[A-Za-z0-9_-]{8,32}$/;
const httpsUrl = (v) => (/^https:\/\/[^\s"'<>()\\]+$/i.test(String(v || '')) ? String(v) : '');

/**
 * The approved facts of one prospect in the shape buildProspectVariant reads. Only what researchValues returns is used: values the user
 * approved or typed (business name, product, service, an offer that is still in date). Pictures and the logo need usage rights, which Outreach does
 * not track, so none are passed on. Brand colour, contact details, price, headline, button text and booking / purchase links are passed on ONLY when the user
 * approved (or typed) that exact value as an approved variable (VO-10, research/approvedVars.js); an unapproved or missing one is absent.
 */
export function approvedProfileFor(prospect, rec, profile = null, { now = Date.now() } = {}) {
  const v = researchValues(rec, { now }).values;
  const website = httpsUrl(profile?.website) || (rec?.identity ? `https://${rec.identity}` : '');
  const ends = rec?.approved?.offerExpiresAt && Number.isFinite(Date.parse(rec.approved.offerExpiresAt)) ? new Date(rec.approved.offerExpiresAt).toISOString().slice(0, 10) : '';
  return {
    website,
    approvedFields: v.businessname ? ['business.name'] : [],
    business: v.businessname ? { name: { value: v.businessname } } : {},
    brand: {}, assets: [],
    // The product / service the user CHOSE brings the description its own page published (VO-05). Its picture needs usage rights Outreach does not track, so it is not passed on; its price and
    // buy / booking links stay in scripts, because a page's own buttons belong to the sender.
    services: v.service ? [{ name: v.service, approved: true, ...(chosenItem(rec, 'service')?.description ? { description: chosenItem(rec, 'service').description } : {}) }] : [],
    products: v.product ? [{ name: v.product, approved: true, ...(chosenItem(rec, 'product')?.description ? { description: chosenItem(rec, 'product').description } : {}) }] : [],
    offers: v.offer ? [{ name: v.offer, approved: true, ...(ends ? { endsAt: ends } : {}) }] : [],
    ...(() => { const f = variantFields(rec, { now }); return { approvedVars: f.fields, approvedVarsOmitted: f.omitted }; })(),
  };
}

const hasApproved = (p) => !!(p.approvedFields.length || p.services.length || p.products.length || p.offers.length || Object.keys(p.approvedVars || {}).length);
const REVIEWED = ['approved', 'overridden'];

/** What would go on the page, and whether it may be made at all. `factsStatus` is the Review card's state of the prospect's "Business facts". */
export function planPersonalPage({ prospect, rec = null, profile = null, factsStatus = '', extras = {}, now = Date.now() } = {}) {
  const none = { variant: {}, transfer: { included: [], omitted: [] }, warnings: [] };
  if (!prospect?.id) return { ok: false, reason: 'Unknown prospect', ...none };
  if (!REVIEWED.includes(factsStatus)) return { ok: false, reason: 'Approve this prospect’s business facts in the Review card first. Only approved facts go on a page.', ...none };
  const approved = approvedProfileFor(prospect, rec, profile, { now });
  if (!hasApproved(approved)) return { ok: false, reason: 'No approved business name, product, service or offer for this prospect yet. Approve or type one in Research.', ...none };
  // A saved or researched profile of another business is never used for this prospect (changed website, wrong match).
  if (!sameBusiness(prospect, approved)) return { ok: false, reason: 'The research profile belongs to a different business than this prospect. Research it again.', ...none };
  const built = buildProspectVariant(prospect, approved, { ...extras, now });
  return { ok: built.ok, ...(built.ok ? {} : { reason: built.reason }), variant: built.variant, transfer: built.transfer, warnings: built.warnings, ...(built.bookingUrl ? { bookingUrl: built.bookingUrl } : {}) };
}

/**
 * @param {{ prospect:object, rec?:object, profile?:object|null, factsStatus:string, host:Function|null,
 *   master?:{ pageId?:string, template?:string, title?:string, videoUrl?:string, posterUrl?:string, duration?:number },
 *   extras?:{ video?:string, thumbnail?:string, bookingUrl?:string, ctaLabel?:string }, now?:number }} i
 * @returns {Promise<{ok:true, page:object, masterPageId:string, transfer:object, warnings:string[]}|{ok:false, reason:string}>}
 */
export async function createPersonalPage({ prospect, rec = null, profile = null, factsStatus = '', host = null, master = {}, extras = {}, now = Date.now() } = {}) {
  if (typeof host !== 'function') return { ok: false, reason: 'Personal pages need the Video Pages tools of the app, which are not available here. Open Video Outreach from the app.' };
  const plan = planPersonalPage({ prospect, rec, profile, factsStatus, extras, now });
  if (!plan.ok) return { ok: false, reason: plan.reason };
  const existing = cleanProspectPage(prospect.page);
  let out;
  try {
    out = await host({
      masterPageId: PAGE_ID.test(String(master.pageId || '')) ? master.pageId : '',
      template: String(master.template || ''), title: String(master.title || '').slice(0, 200), videoUrl: httpsUrl(master.videoUrl), posterUrl: httpsUrl(master.posterUrl), duration: Number(master.duration) || null,
      contact: { firstname: prospect.firstName || '', lastname: prospect.lastName || '', company: prospect.company || '', role: prospect.jobTitle || '' },
      existing: existing ? { pageId: existing.pageId, contactId: existing.contactId } : null,
      variant: plan.variant,
    });
  } catch (err) { return { ok: false, reason: String(err?.message || 'The page could not be made').slice(0, 200) }; }
  // Whatever the host says, the page is a draft unless it reports the master page already live (published somewhere else, never here).
  const page = cleanProspectPage({ pageId: out?.pageId, contactId: out?.contactId, url: out?.url, status: out?.published === true ? 'published' : 'draft', updatedAt: new Date(now).toISOString() });
  if (!page) return { ok: false, reason: 'The page tool returned an unusable link' };
  return { ok: true, page, masterPageId: PAGE_ID.test(String(out?.masterPageId || out?.pageId || '')) ? (out.masterPageId || out.pageId) : page.pageId, transfer: plan.transfer, warnings: plan.warnings, variant: plan.variant };
}

/** The contacts with the page link set on one prospect (every other field and contact untouched). */
export function attachPage(contacts, prospectId, page) {
  return attachPageLink(contacts, { [String(prospectId)]: page }).contacts;
}

export function describePage(page) {
  const p = cleanProspectPage(page);
  if (!p) return 'No personal page yet';
  return p.status === 'published' ? 'Personal page (its page is published)' : 'Draft personal page (not published)';
}

/**
 * One shared "make this prospect's draft page" action for the per-prospect button and the bulk run. Calls are queued one after another, so two
 * prospects never create two master pages at once. The first success remembers the master page on the draft (`draft.personalPages`).
 * @param {{ getDraft:()=>object, recOf:(c:object)=>object|null, profileOf:(rec:object|null)=>object|null, factsStatusOf:(c:object)=>string, host:()=>Function|null, persist?:()=>void, now?:()=>number }} d
 * @returns {{ make:(contact:object)=>Promise<object> }}
 */
export function createPageMaker({ getDraft, recOf, profileOf, factsStatusOf, host, persist = () => {}, now = Date.now }) {
  let chain = Promise.resolve();
  const run = async (contact) => {
    const draft = getDraft();
    const rec = recOf(contact); let profile = null; try { profile = profileOf(rec); } catch { profile = null; }
    const video = draft.campaign?.url || draft.video?.url || '';
    // THIS prospect's own thumbnail (their link only, matched by contact id; a still, never an animated GIF): their page's poster and link preview.
    const thumbnail = shareImageFor((draft.campaign?.links || []).find((l) => String(l.contactId) === String(contact.id)));
    const done = await createPersonalPage({
      prospect: contact, rec, profile, factsStatus: factsStatusOf(contact), host: host(),
      master: { pageId: draft.personalPages?.masterPageId || draft.campaign?.page?.id || '', template: draft.page?.template || '', title: draft.name || '', videoUrl: video, duration: draft.video?.duration },
      extras: { video, personalImage: getDraft().hostImages?.[String(contact.id)]?.images?.[0] || '', thumbnail, bookingUrl: draft.cta?.url || '', ctaLabel: draft.cta?.label || '' },
      now: now(),
    });
    if (!done.ok) return done;
    draft.personalPages = { ...(draft.personalPages || {}), masterPageId: done.masterPageId };
    draft.contacts = attachPage(draft.contacts, contact.id, done.page);
    // What the review table shows for this page (facts used, the thumbnail on it). Making the page again with new facts or a new thumbnail needs a new look.
    draft.pageReview = { ...(draft.pageReview || {}), [String(contact.id)]: reviewEntryAfterBuild(draft.pageReview?.[String(contact.id)], { transfer: done.transfer, thumbnailUrl: done.variant?.thumbnail || '', now: now() }) };
    persist();
    return done;
  };
  return { make: (contact) => { const next = chain.then(() => run(contact), () => run(contact)); chain = next.catch(() => {}); return next; } };
}
