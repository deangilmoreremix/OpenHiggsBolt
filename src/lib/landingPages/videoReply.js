/**
 * Video replies: a visitor of a published page records a short answer with their own camera and it reaches the page owner's
 * Leads tab. Pure helpers shared by the page block, the upload route and the Leads tab (no DOM, no network).
 *
 * Only native browser APIs are used (getUserMedia + MediaRecorder). Nothing is uploaded until the visitor presses Send.
 */

/** The answer key under which the stored file's private path is saved with the lead. */
export const REPLY_KEY = 'VIDEO REPLY';
export const REPLY_MAX_BYTES = 25 * 1024 * 1024;
export const REPLY_MAX_SECONDS = 120;
export const REPLY_MIN_SECONDS = 1;
export const REPLY_BUCKET = 'page-responses';

/** Container types a browser can record and the owner can play back. Order = preference. */
export const REPLY_MIME_PREFERENCE = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
const ALLOWED_BASE = new Set(['video/webm', 'video/mp4']);

/** The bare container type of a Content-Type or MediaRecorder mime ("video/webm;codecs=vp9,opus" -> "video/webm"), or '' when not allowed. */
export function replyBaseMime(mime) {
  const base = String(mime || '').split(';')[0].trim().toLowerCase();
  return ALLOWED_BASE.has(base) ? base : '';
}
export const replyExtension = (mime) => (replyBaseMime(mime) === 'video/mp4' ? 'mp4' : 'webm');

/** First recordable type this browser supports (MediaRecorder.isTypeSupported), or '' to let the browser choose. */
export function pickReplyMime(MR = typeof MediaRecorder !== 'undefined' ? MediaRecorder : undefined) {
  if (!MR || typeof MR.isTypeSupported !== 'function') return '';
  return REPLY_MIME_PREFERENCE.find((m) => { try { return MR.isTypeSupported(m); } catch { return false; } }) || '';
}

/**
 * What this browser can do, by feature detection (never by user agent).
 * `ok` = can record; `upload` = can at least send a file chosen from the device (the fallback).
 */
export function replyCapabilities(env = typeof window !== 'undefined' ? window : {}) {
  const md = env.navigator?.mediaDevices;
  const record = !!(md && typeof md.getUserMedia === 'function' && typeof env.MediaRecorder === 'function' && env.isSecureContext !== false);
  const upload = typeof env.FormData === 'function' && typeof env.Blob === 'function';
  let reason = '';
  if (!record) {
    if (env.isSecureContext === false) reason = 'Recording needs a secure (https) page.';
    else if (!md || typeof md.getUserMedia !== 'function') reason = 'This browser cannot use the camera here.';
    else reason = 'This browser cannot record video.';
  }
  return { record, upload, ok: record, reason };
}

/** A recording or chosen file is acceptable? Returns { ok, error }. Size and type are checked again on the server. */
export function checkReply({ size, type, seconds } = {}) {
  if (!replyBaseMime(type)) return { ok: false, error: 'Send a WebM or MP4 video.' };
  if (!(size > 0)) return { ok: false, error: 'That recording is empty. Please record again.' };
  if (size > REPLY_MAX_BYTES) return { ok: false, error: `That video is too large (the limit is ${Math.round(REPLY_MAX_BYTES / 1048576)} MB). Please record a shorter answer.` };
  if (typeof seconds === 'number' && seconds > REPLY_MAX_SECONDS + 1) return { ok: false, error: `Please keep it under ${REPLY_MAX_SECONDS / 60} minutes.` };
  return { ok: true, error: '' };
}

const PAGE_ID = /^[A-Za-z0-9_-]{6,64}$/;
const FILE = /^[a-f0-9-]{36}\.(webm|mp4)$/;
/** Storage path of a reply: one folder per page, so a reply can never be read through another page's lead. */
export const replyPath = (pageId, uuid, mime) => `${pageId}/${uuid}.${replyExtension(mime)}`;
/** True when `path` is a well-formed reply path of exactly this page (what the owner-playback route accepts). */
export function isReplyPathOf(pageId, path) {
  const s = String(path || '');
  const i = s.indexOf('/');
  return PAGE_ID.test(String(pageId || '')) && i > 0 && s.slice(0, i) === pageId && FILE.test(s.slice(i + 1));
}

/** mm:ss label for the recording timer. */
export function replyClock(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** The owner's review of a reply. `pending` is stored as NULL; only approved / rejected are written. */
const REVIEW_VALUES = ['approved', 'rejected', 'pending'];
export const REVIEW_LABEL = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' };
/** What the Leads list shows for a stored value (anything unknown reads as pending). */
export const reviewOf = (stored) => (stored === 'approved' || stored === 'rejected' ? stored : 'pending');
/**
 * Validates a review request body. Only `leadId` and `review` are read; every other key is ignored (no mass assignment).
 * Returns { ok: true, leadId, review } or { ok: false, error }.
 */
export function parseReviewInput(body) {
  const b = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const raw = b.leadId;
  const leadId = typeof raw === 'number' ? (Number.isSafeInteger(raw) && raw > 0 ? String(raw) : '') : typeof raw === 'string' && /^[1-9][0-9]{0,17}$/.test(raw) ? raw : '';
  if (!leadId) return { ok: false, error: 'Send the lead to review' };
  if (typeof b.review !== 'string' || !REVIEW_VALUES.includes(b.review)) return { ok: false, error: 'review must be approved, rejected or pending' };
  return { ok: true, leadId, review: b.review };
}
