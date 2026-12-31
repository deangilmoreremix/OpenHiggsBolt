// apps/video-outreach/src/lib/outreach/pageShare.js
//
// VO-10 slice C, pure logic. The REVIEW of the draft personal pages and what may be SHARED from them. Nothing here fetches, publishes, sends or opens anything:
// the studio shows the rows, a person approves them, one explicit button asks the host to publish the master page, and the share outputs (CSV, copy, QR, email
// text) are text and pictures the person copies or downloads and sends themselves.
//
//   reviewEntryAfterBuild(prev, { transfer, thumbnailUrl, now })   what `draft.pageReview[id]` keeps about a page just made or updated (approval survives only an identical page)
//   pageReviewRows(draft)         one row per prospect: link, thumbnail present / on the page, approved facts used, status, human approval
//   setApproval(draft, ids, on)   { contacts, pageReview } with the approval set (a person ticks it); a published page keeps its status
//   markPublished(draft, ids)     { contacts } after the host reported the master page live: only approved rows become 'published'
//   shareRows(draft)              the rows that may be shared: a page exists, a person approved it, and it matches the prospect's current thumbnail
//   shareCsv / copyAllText / emailDraftFor / allEmailsText   share text (never sent by the app)
//   previewLinkFor(row)           the recipient's own page address, with a plain note on what opening it does
import { cleanProspectPage } from './prospectPage.js';
import { shareImageFor } from './thumb/link.js';
import { emailFor, csvCell } from './email.js';
import { withPlayerParams } from './personalLink.js';

const clip = (v, n = 160) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const list = (v) => (Array.isArray(v) ? v : []);
const nameOf = (c) => clip([c?.firstName, c?.lastName].filter(Boolean).join(' ') || c?.company || 'Prospect', 80);
const linkOf = (draft, id) => list(draft?.campaign?.links).find((l) => String(l.contactId) === String(id)) || null;
const sameList = (a, b) => JSON.stringify(list(a)) === JSON.stringify(list(b));

/**
 * What the review keeps about one prospect's page. The human approval carries over only when the page is made again with exactly the same facts and thumbnail
 * (so "Update personal page" with nothing new keeps it; anything new must be looked at again).
 */
export function reviewEntryAfterBuild(prev, { transfer = {}, thumbnailUrl = '', now = Date.now() } = {}) {
  const included = list(transfer.included).map((x) => clip(x, 80)).slice(0, 30);
  const omitted = list(transfer.omitted).map((o) => ({ what: clip(o?.what, 60), why: clip(o?.why, 120) })).filter((o) => o.what).slice(0, 30);
  const thumb = String(thumbnailUrl || '');
  const same = !!prev && sameList(prev.included, included) && sameList(prev.omitted, omitted) && String(prev.thumbnailUrl || '') === thumb;
  return { at: new Date(now).toISOString(), included, omitted, thumbnailUrl: thumb, ...(same && prev.approvedAt ? { approvedAt: prev.approvedAt } : {}) };
}

/** @returns {{ id:string, name:string, company:string, pageUrl:string, pageStatus:string, status:string, thumbnailUrl:string, thumbnailPresent:boolean, thumbnailOnPage:boolean, needsUpdate:boolean, reviewed:boolean, facts:string[], omitted:{what:string,why:string}[], approved:boolean, shareable:boolean, madeAt:string }[]} */
export function pageReviewRows(draft) {
  return list(draft?.contacts).map((c) => {
    const id = String(c.id);
    const page = cleanProspectPage(c.page);
    const rev = draft?.pageReview?.[id] || null;
    const link = linkOf(draft, id);
    const thumbnailUrl = shareImageFor(link);
    const needsUpdate = !!page && (!rev || String(rev.thumbnailUrl || '') !== thumbnailUrl);
    const approved = !!page && !!rev?.approvedAt && !needsUpdate;
    const pageStatus = page ? page.status : 'none';
    const status = !page ? 'No page yet' : needsUpdate ? (rev ? 'Update needed (new thumbnail)' : 'Update needed (review it)') : approved ? (pageStatus === 'published' ? 'Approved, published' : 'Approved, not published') : 'Draft, needs your review';
    return {
      id, contactId: page?.contactId || '', pageId: page?.pageId || '', name: nameOf(c), company: clip(c.company, 80), pageUrl: page?.url ? withPlayerParams(page.url, link) : '', pageStatus, status,
      thumbnailUrl, thumbnailPresent: !!thumbnailUrl, thumbnailOnPage: !!page && !!thumbnailUrl && rev?.thumbnailUrl === thumbnailUrl,
      needsUpdate, reviewed: !!rev, facts: list(rev?.included), omitted: list(rev?.omitted), approved, shareable: approved, madeAt: rev?.at || page?.updatedAt || '',
    };
  });
}

/** Set (or clear) the human approval on rows that can be approved: a page exists and it is up to date. A published page keeps its status; a draft becomes 'approved' (or back to 'draft'). */
export function setApproval(draft, ids, on, { now = Date.now() } = {}) {
  const want = new Set(list(ids).map(String));
  const rows = new Map(pageReviewRows(draft).map((r) => [r.id, r]));
  const pageReview = { ...(draft?.pageReview || {}) };
  let changed = 0;
  const contacts = list(draft?.contacts).map((c) => {
    const id = String(c.id); const r = rows.get(id); const page = cleanProspectPage(c.page);
    if (!want.has(id) || !r || !page || r.needsUpdate || !pageReview[id]) return c;
    const next = { ...pageReview[id] };
    if (on) next.approvedAt = new Date(now).toISOString(); else delete next.approvedAt;
    pageReview[id] = next; changed += 1;
    const status = page.status === 'published' ? 'published' : on ? 'approved' : 'draft';
    return { ...c, page: { ...c.page, status } };
  });
  return { contacts, pageReview, changed };
}

/** After the host says the master page is live: the approved rows become 'published'. Rows nobody approved stay as they are (and are never shared). */
export function markPublished(draft) {
  const ok = new Set(pageReviewRows(draft).filter((r) => r.approved).map((r) => r.id));
  let published = 0;
  const contacts = list(draft?.contacts).map((c) => {
    const page = cleanProspectPage(c.page);
    if (!page || !ok.has(String(c.id))) return c;
    published += 1;
    return { ...c, page: { ...c.page, status: 'published' } };
  });
  return { contacts, published };
}

/** What may be shared: the same rows, only the ones a person approved, with their personal link and their own still thumbnail. */
export function shareRows(draft) {
  const byId = new Map(list(draft?.contacts).map((c) => [String(c.id), c]));
  return pageReviewRows(draft).filter((r) => r.shareable && r.pageUrl).map((r) => ({ ...r, contact: byId.get(r.id) || {}, link: r.pageUrl }));
}

const HEAD = ['Prospect', 'Company', 'Personal link', 'Thumbnail URL', 'Status'];
/** CSV of the shareable rows. Email is added only on request; cells that start with = + - @ are neutralised. */
export function shareCsv(rows, { includeEmail = false } = {}) {
  const head = includeEmail ? [...HEAD.slice(0, 2), 'Email', ...HEAD.slice(2)] : HEAD;
  const lines = [head.map(csvCell).join(',')];
  for (const r of list(rows)) lines.push([r.name, r.company, ...(includeEmail ? [r.contact?.email || ''] : []), r.pageUrl, r.thumbnailUrl, r.status].map(csvCell).join(','));
  return `${lines.join('\r\n')}\r\n`;
}

/** "Name: link" per line, for pasting. */
export const copyAllText = (rows) => list(rows).map((r) => `${r.name}: ${r.pageUrl}`).join('\n');

/** The email for one prospect with THEIR page link and thumbnail in it: { to, subject, text, html }. The studio never sends it: the person copies it. */
export function emailDraftFor(draft, row) {
  return emailFor({ email: draft?.email, fallbacks: draft?.fallbacks, contact: row.contact || {}, link: row.pageUrl, thumbnailUrl: row.thumbnailUrl });
}

/** Every shareable prospect's email as plain text (To, Subject, body), one after another. */
export function allEmailsText(draft, rows) {
  return list(rows).map((r) => { const m = emailDraftFor(draft, r); return `To: ${m.to}\nSubject: ${m.subject}\n\n${m.text}\n`; }).join('\n----------------------------------------\n\n');
}

/**
 * The recipient's own page, opened for the page's owner: `?preview=1` makes the page server NOT record the visit (only when the owner is signed in to the app in the same
 * browser; anyone else who adds it is recorded as usual). The link that is shared never carries it.
 */
export function previewLinkFor(row) {
  const u = String(row?.pageUrl || '');
  return { href: u ? `${u}${u.includes('?') ? '&' : '?'}preview=1` : '', note: 'Opens exactly what this prospect sees. While you are signed in it is not counted as a visit from them; if you are signed out it is.' };
}

/** The summary line above the table. */
export function reviewSummary(rows) {
  const l = list(rows); const n = (f) => l.filter(f).length;
  return { total: l.length, withPage: n((r) => r.pageUrl), approved: n((r) => r.approved), published: n((r) => r.approved && r.pageStatus === 'published'), needsUpdate: n((r) => r.needsUpdate), withThumbnail: n((r) => r.thumbnailPresent) };
}

/**
 * Which personal links must be switched off (revoked) and which switched on again before the campaign page is published. A link is live only when a person ticked
 * its page: every other link that has a page on this campaign page is held (it shows the generic page), a ticked one that was held is restored.
 * `draft.linksHeld[contactId]` remembers what was already done, so a repeat makes no needless calls.
 * @returns {{ revoke:{id:string,contactId:string}[], restore:{id:string,contactId:string}[], live:number, held:number }}
 */
export function linkPlan(draft, masterPageId) {
  const held = draft?.linksHeld || {};
  const mine = pageReviewRows(draft).filter((r) => r.contactId && r.pageId === masterPageId);
  const live = mine.filter((r) => r.approved); const off = mine.filter((r) => !r.approved);
  return {
    revoke: off.filter((r) => !held[r.contactId]).map((r) => ({ id: r.id, contactId: r.contactId })),
    restore: live.filter((r) => held[r.contactId]).map((r) => ({ id: r.id, contactId: r.contactId })),
    live: live.length, held: off.length,
  };
}

/** The exact words of the Publish confirm: how many personal links go live and how many stay switched off. */
export const publishConfirmText = (plan) => `Publish the campaign page now? ${plan.live} personal link${plan.live === 1 ? '' : 's'} (the pages you ticked) will go live for anyone who has them. ${plan.held} other personal link${plan.held === 1 ? ' with a draft page stays' : 's with a draft page stay'} switched off and show${plan.held === 1 ? 's' : ''} the generic page. Nothing is sent.`;
