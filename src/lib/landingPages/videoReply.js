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
/** The ONE store for new replies, shared with remix-new-editor: private bucket + table `landing_page_video_responses`. */
export const REPLY_BUCKET = 'page-video-responses';
export const REPLY_TABLE = 'landing_page_video_responses';
/** The older private bucket. Read-only: replies already stored there stay playable for the owner, nothing new is written. */
export const REPLY_LEGACY_BUCKET = 'page-responses';
/** The consent wording stored with a reply when the page does not set its own (same text as remix-new-editor). */
export const REPLY_CONSENT_TEXT = 'I agree that the page owner may watch and keep this video to reply to me.';
/** Recorder settings chosen so a take at the longest length (2 min) stays near 23.5 MB: under REPLY_MAX_BYTES. */
export const REPLY_VIDEO_BPS = 1_500_000;
export const REPLY_AUDIO_BPS = 64_000;
/** The recorder stops by itself once the chunks held reach this many bytes (a margin below REPLY_MAX_BYTES for the last chunk). */
export const REPLY_STOP_BYTES = Math.floor(REPLY_MAX_BYTES * 0.9);
/** At most this many reply uploads per page per hour (counted from the page's stored reply leads). */
export const REPLY_PAGE_HOURLY_MAX = 30;

/** MediaRecorder options for a take: the chosen container plus the bitrates that keep it under the size limit. */
export const replyRecorderOptions = (mime) => ({ ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: REPLY_VIDEO_BPS, audioBitsPerSecond: REPLY_AUDIO_BPS });

/**
 * The small text answers travel as request HEADERS, not in the URL (URLs end up in access logs and referrers). Each value is
 * URL-encoded (header values must be plain ASCII). Caps: the RAW value is cut to the length below, then the ENCODED value must
 * be at most REPLY_HEADER_MAX characters or the header is not sent (a longer one is ignored by the server). With 7 headers the
 * worst case is about 14 KB only if every field is full of non-ASCII text; ordinary values are a few hundred bytes.
 */
export const REPLY_HEADER_MAX = 2000;
export const REPLY_FIELDS = {
  contactId: { header: 'X-Reply-Contact', max: 40 },
  name: { header: 'X-Reply-Name', max: 120 },
  email: { header: 'X-Reply-Email', max: 200 },
  message: { header: 'X-Reply-Message', max: 400 },
  submissionId: { header: 'X-Reply-Submission', max: 80 },
  session: { header: 'X-Reply-Session', max: 64 },
  consent: { header: 'X-Reply-Consent', max: 500 },       // the wording the visitor agreed to; no wording = no consent = refused
  duration: { header: 'X-Reply-Duration', max: 8 },        // seconds, one decimal
};
export const REPLY_ATTRIBUTION_HEADER = 'X-Reply-Attribution';
/** Longest attribution JSON (characters) that is sent. Fields are DROPPED to fit; the JSON text is never cut. */
export const REPLY_ATTRIBUTION_MAX = 600;

/** The attribution reduced to whole fields that fit `max` characters as JSON (string / number values only). Never cuts a value or the JSON. */
export function capAttribution(raw, max = REPLY_ATTRIBUTION_MAX) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const kept = {};
  let size = 2;
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v !== 'string' && typeof v !== 'number') continue;
    const cost = `${JSON.stringify(k)}:${JSON.stringify(v)},`.length;   // each field is measured whole, before it is added
    if (size + cost > max) continue;                                   // too big for what is left: drop this field, try the next
    kept[k] = v; size += cost;
  }
  return Object.keys(kept).length ? kept : null;
}

const safeEncode = (s) => { try { return encodeURIComponent(s); } catch { return ''; } };   // a lone surrogate throws URIError
const safeDecode = (s) => { try { return decodeURIComponent(s); } catch { return ''; } };
const clip = (s, n) => Array.from(String(s)).slice(0, n).join('');

/** { 'X-Reply-Name': '<encoded>', ... } for the fields that have a value and fit the caps. */
export function replyHeaders(fields = {}) {
  const out = {};
  for (const [key, spec] of Object.entries(REPLY_FIELDS)) {
    const v = fields[key];
    if (v === undefined || v === null || v === '') continue;
    const enc = safeEncode(clip(v, spec.max));
    if (enc && enc.length <= REPLY_HEADER_MAX) out[spec.header] = enc;
  }
  const attr = capAttribution(fields.attribution);
  if (attr) { const enc = safeEncode(JSON.stringify(attr)); if (enc && enc.length <= REPLY_HEADER_MAX) out[REPLY_ATTRIBUTION_HEADER] = enc; }
  return out;
}

/** The fields back from request headers (`get(name)` like Headers.get). Over-long or undecodable values are ignored. */
export function parseReplyHeaders(get) {
  const read = (name, max) => {
    const v = get(name);
    if (!v || v.length > REPLY_HEADER_MAX) return '';
    return clip(safeDecode(v), max);
  };
  const out = {};
  for (const [key, spec] of Object.entries(REPLY_FIELDS)) out[key] = read(spec.header, spec.max);
  let attribution;
  const raw = get(REPLY_ATTRIBUTION_HEADER);
  const a = raw && raw.length <= REPLY_HEADER_MAX ? safeDecode(raw) : '';
  if (a && a.length <= REPLY_ATTRIBUTION_MAX) { try { attribution = JSON.parse(a); } catch { attribution = undefined; } }   // too long = ignored whole, never cut
  out.attribution = attribution;
  return out;
}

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
const FILE = /^[a-z0-9]{8,32}\.(webm|mp4)$/;              // new store: <pageId>/<random>.<ext> (same shape remix-new-editor writes)
const LEGACY_FILE = /^[a-f0-9-]{36}\.(webm|mp4)$/;        // old bucket: <pageId>/<uuid>.<ext>
/** Storage path of a reply: one folder per page, so a reply can never be read through another page's lead. */
export const replyPath = (pageId, uuid, mime) => `${pageId}/${String(uuid).replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 32)}.${replyExtension(mime)}`;
/** True when `path` is an old-bucket path (a dashed uuid file name). Such a file is read from REPLY_LEGACY_BUCKET. */
export const isLegacyReplyPath = (path) => LEGACY_FILE.test(String(path || '').split('/')[1] || '');
/** The bucket a stored path lives in. */
export const replyBucketOf = (path) => (isLegacyReplyPath(path) ? REPLY_LEGACY_BUCKET : REPLY_BUCKET);
/** True when `path` is a well-formed reply path of exactly this page (what the owner-playback route accepts). */
export function isReplyPathOf(pageId, path) {
  const s = String(path || '');
  const i = s.indexOf('/');
  return PAGE_ID.test(String(pageId || '')) && i > 0 && s.slice(0, i) === pageId && (FILE.test(s.slice(i + 1)) || LEGACY_FILE.test(s.slice(i + 1)));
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

/**
 * Length in seconds of a chosen video file (metadata only), or NaN when it cannot be determined. A WebM written by a browser recorder
 * usually has no duration in its header, so the element reports Infinity until it is seeked: seek far past the end, then read the
 * duration the browser works out (durationchange / timeupdate). A timeout covers files the browser never fires an event for.
 * The element and URL helpers are injectable so the logic runs without a DOM.
 */
export function readVideoDuration(file, { createVideo = () => document.createElement('video'), createUrl = (f) => URL.createObjectURL(f), revokeUrl = (u) => URL.revokeObjectURL(u), timeoutMs = 8000 } = {}) {
  return new Promise((resolve) => {
    let finished = false; let url = ''; let timer;
    const done = (n) => {
      if (finished) return; finished = true; clearTimeout(timer);
      try { if (url) revokeUrl(url); } catch { /* already revoked */ }
      resolve(Number.isFinite(n) && n > 0 ? n : NaN);
    };
    try {
      const v = createVideo(); url = createUrl(file);
      timer = setTimeout(() => done(NaN), timeoutMs);
      v.preload = 'metadata';
      v.onerror = () => done(NaN);
      const settle = () => { if (Number.isFinite(v.duration)) done(v.duration); };
      v.onloadedmetadata = () => {
        if (Number.isFinite(v.duration)) { done(v.duration); return; }
        v.ondurationchange = settle; v.ontimeupdate = settle;
        v.currentTime = 1e101;                       // seek past the end so the browser measures the real length
      };
      v.src = url;
    } catch { done(NaN); }
  });
}
