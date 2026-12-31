/**
 * Server side of video replies. A visitor of a PUBLISHED page sends one recorded answer; it is stored in the private bucket
 * `page-video-responses` (one folder per page) with a row in `landing_page_video_responses` (consent, duration, attribution: the
 * ONE store shared with remix-new-editor) and ALSO saved as an ordinary lead of that page whose `VIDEO REPLY` answer holds the
 * file's path, so it shows up in the existing Leads tab, CSV, alerts and webhooks. Only the page owner can get a short-lived
 * link to play it. Replies stored earlier in the old bucket `page-responses` are still signed for the owner (read-only).
 */
import { randomUUID } from 'node:crypto';
import { HttpError } from './errors.js';
import { getPublishedPage, getOwnedPage, submitLead, validPageId } from './pages.js';
import { REPLY_KEY, REPLY_BUCKET, REPLY_TABLE, REPLY_MAX_SECONDS, replyBucketOf, REPLY_MAX_BYTES, REPLY_PAGE_HOURLY_MAX, checkReply, capAttribution, replyBaseMime, replyPath, isReplyPathOf, parseReviewInput, reviewOf } from '../videoReply.js';

const bad = (code, message) => new HttpError(400, code, message);
const SIGNED_SECONDS = 600;

/** MP4 brands a video can carry. Image (heic, mif1), audio (M4A ), QuickTime (qt  ) and other brands are refused. */
const MP4_VIDEO_BRANDS = new Set(['isom', 'iso2', 'iso3', 'iso4', 'iso5', 'iso6', 'mp41', 'mp42', 'avc1', 'dash', 'M4V ']);
const ascii = (b, from, to) => String.fromCharCode(...b.subarray(from, to));

/** EBML variable-length number at `at`: { len, value } (value keeps the length marker when `keepMarker`), or null when malformed. */
function vint(b, at, keepMarker) {
  const first = b[at];
  if (!first) return null;
  let len = 1;
  while (len <= 8 && !(first & (0x80 >> (len - 1)))) len++;
  if (len > 8 || at + len > b.length) return null;
  let value = keepMarker ? first : first & (0xff >> len);
  for (let i = 1; i < len; i++) value = value * 256 + b[at + i];
  return { len, value };
}

/** The DocType string of the EBML header (the first element of a WebM or Matroska file), or '' when the header is malformed. */
function ebmlDocType(b) {
  const size = vint(b, 4, false);
  if (!size) return '';
  let at = 4 + size.len;
  const end = Math.min(b.length, at + size.value, at + 128);
  while (at < end) {
    const id = vint(b, at, true); if (!id) return '';
    const len = vint(b, at + id.len, false); if (!len) return '';
    const body = at + id.len + len.len;
    if (id.value === 0x4282) return len.value <= 16 && body + len.value <= b.length ? ascii(b, body, body + len.value) : '';
    at = body + len.value;
  }
  return '';
}

/**
 * The first bytes must really be the container the Content-Type claims (a renamed file is refused).
 * MP4: an `ftyp` box whose major brand is a video brand. WebM: an EBML header whose DocType is exactly "webm" (not Matroska).
 */
export function sniffReply(bytes, mime) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  const base = replyBaseMime(mime);
  if (base === 'video/webm') return b.length > 16 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 && ebmlDocType(b) === 'webm';
  if (base === 'video/mp4') return b.length >= 16 && ascii(b, 4, 8) === 'ftyp' && (b[0] * 2 ** 24 + (b[1] << 16) + (b[2] << 8) + b[3]) >= 16 && MP4_VIDEO_BRANDS.has(ascii(b, 8, 12));
  return false;
}

/**
 * Reads a request body into one Uint8Array, counting bytes as they arrive and giving up (413) the moment more than `max` came,
 * whatever the Content-Length claimed. `body` is a web ReadableStream (Request.body) or null.
 */
export async function readBodyCapped(body, max) {
  if (!body) return new Uint8Array(0);
  const reader = body.getReader();
  const parts = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > max) throw new HttpError(413, 'TOO_LARGE', 'That video is too large. Please record a shorter answer.');
      parts.push(value);
    }
  } catch (err) {
    try { await reader.cancel(); } catch { /* already closed */ }
    throw err;
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.byteLength; }
  return out;
}

/** Deletes one stored file and never throws: a failed clean-up is logged (the file is then an orphan the owner's page delete sweeps). */
async function discardUpload(db, path) {
  try {
    const res = await db.storage.from(replyBucketOf(path)).remove([path]);
    if (res?.error) console.warn('[landing-pages] could not remove a reply upload:', res.error.message || res.error);
  } catch (e) {
    console.warn('[landing-pages] could not remove a reply upload:', e?.message || e);
  }
}

/** Throws 429 when the page already took REPLY_PAGE_HOURLY_MAX replies in the last hour (counted from its stored reply leads). Fails open if the count cannot be read. */
async function checkPageRate(db, pageId, now = Date.now()) {
  try {
    const since = new Date(now - 3600_000).toISOString();
    const { data, error } = await db.from('landing_page_leads').select('data').eq('page_id', pageId).gte('created_at', since).limit(REPLY_PAGE_HOURLY_MAX * 4);
    if (error || !Array.isArray(data)) return;
    if (data.filter((r) => r?.data && typeof r.data[REPLY_KEY] === 'string').length >= REPLY_PAGE_HOURLY_MAX) throw new HttpError(429, 'PAGE_BUSY', 'This page is getting a lot of replies right now. Please try again later.');
  } catch (e) {
    if (e instanceof HttpError) throw e;
  }
}

/** The database-backed counter both apps share (rate_limit_check). Throws 429 when the page is over its hourly cap; fails open if the RPC is missing. */
async function checkSharedRate(db, pageId) {
  if (typeof db.rpc !== 'function') return;
  try {
    const { data } = await db.rpc('rate_limit_check', { p_scope: 'video-response', p_key: pageId, p_limit: 40, p_window_seconds: 3600 });
    if (data?.allowed === false) throw new HttpError(429, 'PAGE_BUSY', 'This page is getting a lot of replies right now. Please try again later.');
  } catch (e) {
    if (e instanceof HttpError) throw e;
  }
}

/** Removes the row written for a send that did not complete. Never throws. */
async function discardRow(db, id) {
  if (!id) return;
  try { await db.from(REPLY_TABLE).delete().eq('id', id); } catch { /* the owner can delete it from the list */ }
}

const text = (v, n) => (typeof v === 'string' ? v.trim().replace(/[\u0000-\u001f]/g, ' ').slice(0, n) : '');

/**
 * @param {any} db service-role client
 * @param {string} pageKey page id or custom link name
 * @param {{ bytes: Uint8Array, mime: string, consentText: string, durationS: number, contactId?: string|null, name?: string, email?: string, message?: string, submissionId?: string, attribution?: any }} reply
 */
export async function saveVideoReply(db, pageKey, reply) {
  const page = await getPublishedPage(db, pageKey);
  if (!page) throw new HttpError(404, 'NOT_FOUND', 'Page not found');
  const mime = replyBaseMime(reply.mime);
  const size = reply.bytes?.length || 0;
  const verdict = checkReply({ size, type: mime });
  if (!verdict.ok) throw bad(size > REPLY_MAX_BYTES ? 'TOO_LARGE' : 'BAD_VIDEO', verdict.error);
  if (!sniffReply(reply.bytes, mime)) throw bad('BAD_VIDEO', 'That file is not a WebM or MP4 video.');
  const email = text(reply.email, 200);
  if (email && !/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email)) throw bad('BAD_EMAIL', 'Enter a valid email');
  const consentText = text(reply.consentText, 500);
  if (!consentText) throw bad('CONSENT_REQUIRED', 'Please tick the consent box before sending.');
  const durationS = Math.round(Number(reply.durationS) * 10) / 10;
  if (!Number.isFinite(durationS) || durationS < 1) throw bad('BAD_DURATION', 'The video is too short.');
  if (durationS > REPLY_MAX_SECONDS + 5) throw bad('TOO_LONG', 'Please keep it under 2 minutes.');
  await checkPageRate(db, page.id);
  await checkSharedRate(db, page.id);
  const { data: owner } = await db.from('landing_pages').select('clerk_user_id').eq('id', page.id).maybeSingle();
  if (!owner?.clerk_user_id) throw new HttpError(404, 'NOT_FOUND', 'Page not found');
  const path = replyPath(page.id, randomUUID(), mime);
  let up;
  try { up = await db.storage.from(REPLY_BUCKET).upload(path, reply.bytes, { contentType: mime, upsert: false }); } catch (e) { up = { error: e || new Error('upload failed') }; }
  if (up?.error) {
    await discardUpload(db, path);   // a half-written object may exist
    throw new HttpError(500, 'UPLOAD_FAILED', 'Could not save your video. Please try again.');
  }
  const name = text(reply.name, 120);
  const submissionId = /^[A-Za-z0-9_-]{6,80}$/.test(String(reply.submissionId || '')) ? String(reply.submissionId) : null;
  const message = text(reply.message, 400) || 'Video reply';
  const attribution = capAttribution(reply.attribution);
  const { data: row, error: rowErr } = await db.from(REPLY_TABLE).insert({
    page_id: page.id, clerk_user_id: owner.clerk_user_id, storage_path: path, mime,
    duration_s: Math.min(durationS, 125), size_bytes: size, consent_at: new Date().toISOString(), consent_text: consentText,
    name: name || null, email: email || null, submission_id: submissionId, message, attribution,
  }).select('id').single();
  if (rowErr || !row) {
    await discardUpload(db, path);
    if (rowErr?.code === '23505') {
      // The same send arrived twice. Acknowledge it only when the first one really finished (its lead is saved). While the first is
      // still running, or if it failed, answer 409 so the visitor retries: nothing is ever reported as sent that is not stored.
      if (await firstSendFinished(db, page.id, submissionId)) return { status: 'duplicate', contactId: null, data: {}, kind: 'lead-form', path, pageId: page.id };
      throw new HttpError(409, 'IN_PROGRESS', 'Your video is still being saved. Please try sending again in a moment.');
    }
    throw new HttpError(500, 'DB_ERROR', 'Could not save your video. Please try again.');
  }
  const data = { [REPLY_KEY]: path, message };
  if (name) data.name = name;
  if (email) data.email = email;
  let saved;
  try {
    saved = await submitLead(db, page.id, reply.contactId || null, data, 'lead-form', { submissionId: reply.submissionId, attribution: reply.attribution });
  } catch (err) {
    await discardRow(db, row.id);
    await discardUpload(db, path);   // never throws, so the lead error below is what the caller sees
    throw err;
  }
  // A retry of the same send stores nothing new, so the file and row just written would be orphans.
  if (saved.status !== 'stored') { await discardRow(db, row.id); await discardUpload(db, path); }
  else await linkReplyToLead(db, page.id, row.id, saved.contactId, path);
  // pageId is the real page id even when the visitor used a custom link name: interactions and delivery are keyed by it.
  return { ...saved, path, pageId: page.id };
}

/** True when the earlier send with this retry key is complete: its row exists AND its lead (carrying the same file path) is stored. */
async function firstSendFinished(db, pageId, submissionId) {
  try {
    const { data: prior } = await db.from(REPLY_TABLE).select('id, lead_id, storage_path').eq('page_id', pageId).eq('submission_id', submissionId).maybeSingle();
    if (!prior) return false;
    if (prior.lead_id) return true;
    const { data: lead } = await db.from('landing_page_leads').select('id').eq('page_id', pageId).contains('data', { [REPLY_KEY]: prior.storage_path }).limit(1).maybeSingle();
    return !!lead?.id;
  } catch { return false; }
}

/** Best effort: records the personal link and the lead on the reply row. A failure here never fails a stored reply. */
async function linkReplyToLead(db, pageId, rowId, contactId, path) {
  try {
    const patch = {};
    if (contactId) patch.contact_id = contactId;
    const { data: lead } = await db.from('landing_page_leads').select('id').eq('page_id', pageId).contains('data', { [REPLY_KEY]: path }).limit(1).maybeSingle();
    if (lead?.id) patch.lead_id = lead.id;
    if (Object.keys(patch).length) await db.from(REPLY_TABLE).update(patch).eq('id', rowId);
  } catch { /* linkage is a convenience, the reply and the lead are already stored */ }
}

/** A 10-minute link for the OWNER of the page to play one reply. The path must belong to this page's folder. */
export async function signVideoReply(db, userId, pageId, path) {
  if (!validPageId(pageId)) throw bad('BAD_PAGE', 'Bad page id');
  await getOwnedPage(db, userId, pageId);
  if (!isReplyPathOf(pageId, path)) throw bad('BAD_PATH', 'Unknown video');
  const { data, error } = await db.storage.from(replyBucketOf(path)).createSignedUrl(path, SIGNED_SECONDS);
  if (error || !data?.signedUrl) throw new HttpError(404, 'NOT_FOUND', 'That video is no longer available');
  return { url: data.signedUrl, expiresIn: SIGNED_SECONDS };
}

/**
 * Owner: approve, reject or reset (pending) one video reply. The page must be the caller's, the lead must belong to that page and
 * must really hold a reply file of that page. Only the review column is written, with the page and the lead in the filter.
 */
export async function reviewVideoReply(db, userId, pageId, input) {
  const parsed = parseReviewInput(input);
  if (!parsed.ok) throw bad('BAD_REVIEW', parsed.error);
  await getOwnedPage(db, userId, pageId);
  const { data: lead, error } = await db.from('landing_page_leads').select('id, data').eq('id', parsed.leadId).eq('page_id', pageId).maybeSingle();
  if (error) throw new HttpError(500, 'DB_ERROR', 'Could not load the reply');
  if (!lead || !isReplyPathOf(pageId, lead.data?.[REPLY_KEY])) throw new HttpError(404, 'NOT_FOUND', 'Reply not found');
  const value = parsed.review === 'pending' ? null : parsed.review;
  const { error: upErr } = await db.from('landing_page_leads').update({ reply_review: value }).eq('id', parsed.leadId).eq('page_id', pageId);
  if (upErr) {
    // 42703 / PGRST204: the column does not exist yet (migration 20261216100000 not applied).
    if (upErr.code === '42703' || upErr.code === 'PGRST204') throw new HttpError(503, 'REVIEW_UNAVAILABLE', 'Reply review is not available yet');
    throw new HttpError(500, 'DB_ERROR', 'Could not save the review');
  }
  // Mirror the decision on the shared reply row (new store). Older replies have no row; nothing to do then.
  try { await db.from(REPLY_TABLE).update({ review: value }).eq('page_id', pageId).eq('storage_path', lead.data[REPLY_KEY]); } catch { /* the lead's review is the source of truth for the Leads tab */ }
  return { leadId: lead.id, review: reviewOf(value) };
}
