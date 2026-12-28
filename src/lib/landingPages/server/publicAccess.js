/**
 * Who may see /p/<key> right now (VP-106..113), decided on the server for every request so a cached copy, a closed browser
 * or a stale tab can never keep an expired page alive or show a scheduled one early.
 *
 *   loadPublicPage     resolves id-or-slug, then asks accessFor(): private => owner only, scheduled / expired => nobody
 *   explainUnavailable the friendly reason for a not-found screen ('scheduled' | 'expired' | '') without revealing private pages
 *   frameAncestorsFor  the CSP frame-ancestors value for the page (VP-110), '' when no restriction applies
 */
import { accessFor, allowedFrameAncestors, sanitizePublish, scheduleState } from '../enhance/publishing.js';
import { getPublishedPage, validPageId } from './pages.js';

/** Is `userId` the owner of page `pageId`? One narrow query, only made when it can change the answer. */
export async function isPageOwner(db, pageId, userId) {
  if (!userId || !validPageId(pageId)) return false;
  const { data, error } = await db.from('landing_pages').select('id').eq('id', pageId).eq('clerk_user_id', userId).maybeSingle();
  return !error && !!data;
}

/**
 * @param {*} db service-role client
 * @param {string} key page id or custom link name
 * @param {string|null} viewerId Clerk user id of the signed-in viewer, if any
 * @returns {Promise<{page: object|null, decision: {allowed:boolean,status:number,reason:string,fallbackUrl?:string,message?:string}, isOwner:boolean}>}
 */
export async function loadPublicPage(db, key, viewerId = null, now = Date.now()) {
  const page = await getPublishedPage(db, key);
  if (!page) return { page: null, decision: { allowed: false, status: 404, reason: 'unpublished' }, isOwner: false };
  let decision = accessFor(page, { isOwner: false, now });
  let isOwner = false;
  // The signed-in owner is recognised on a LIVE page too (one narrow query, only for a signed-in viewer): the owner's own visits are never counted as visits.
  if (viewerId && await isPageOwner(db, page.id, viewerId)) {
    isOwner = true;
    if (!decision.allowed) decision = accessFor(page, { isOwner: true, now });
  }
  return { page, decision, isOwner };
}

/** 'scheduled' | 'expired' for a page that exists but is outside its window; '' for anything else (private and unknown stay a plain 404). */
export async function explainUnavailable(db, key, now = Date.now()) {
  const page = await getPublishedPage(db, key).catch(() => null);
  if (!page) return { reason: '', message: '' };
  const pub = sanitizePublish(page.config?.publish);
  if (pub.visibility === 'private') return { reason: '', message: '' };
  const state = scheduleState(pub, now);
  if (state === 'scheduled') return { reason: 'scheduled', message: '' };
  if (state === 'expired') return { reason: 'expired', message: pub.expiredMessage || 'This page is no longer available.' };
  return { reason: '', message: '' };
}

/** frame-ancestors source list for /p/<key>, '' = leave the app's policy alone. A private page may only be framed by the app itself. */
export async function frameAncestorsFor(db, key) {
  const page = await getPublishedPage(db, key).catch(() => null);
  if (!page) return '';
  const v = allowedFrameAncestors(page.config?.publish);
  if (v === '*') return '';
  return v === "'none'" ? "'self'" : v;
}
