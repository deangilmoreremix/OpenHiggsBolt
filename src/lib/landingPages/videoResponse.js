// Video response requests on a Video Page: the visitor's side (limits, take check, upload). The owner's side (list, status,
// signed link, delete) is the video-replies route (app/api/landing-pages/[id]/video-replies) called through api.js.
// The recorder itself is apps/video-outreach/src/lib/recorder (startMediaRecorder); no second recorder here.
// The server enforces the same caps again (supabase/functions/video-response/logic.ts): nothing here is trusted.

export const VR_COMPONENT = 'VideoResponse';
export const VR_BUCKET = 'page-video-responses';
export const VR_MAX_BYTES = 50 * 1024 * 1024;
export const VR_MIN_SECONDS = 30;
export const VR_MAX_SECONDS = 120;
export const VR_DEFAULT_SECONDS = 60;
export const VR_ALLOWED_MIME = ['video/webm', 'video/mp4'];
export const VR_STATUSES = ['new', 'seen', 'archived'];
export const VR_DEFAULT_CONSENT = 'I agree that the page owner may watch and keep this video to reply to me.';
/** Bitrates for a reply (about 2.5 Mbit/s video + 96 kbit/s audio = about 19 MB for 60 s), well under the 50 MB cap at 120 s. */
export const VR_RECORDER_OPTIONS = Object.freeze({ videoBitsPerSecond: 2_500_000, audioBitsPerSecond: 96_000 });

export const clampSeconds = (v) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(VR_MIN_SECONDS, Math.min(VR_MAX_SECONDS, n)) : VR_DEFAULT_SECONDS;
};

export const baseMime = (m) => String(m || '').split(';')[0].trim().toLowerCase();

/** Plain-language problem with a take (a recording or a chosen file), or '' when it can be sent. */
export function takeProblem({ size, durationS, mime, maxSeconds }) {
  if (!VR_ALLOWED_MIME.includes(baseMime(mime))) return 'Only WebM or MP4 video can be sent.';
  if (!(size > 0)) return 'The video is empty.';
  if (size > VR_MAX_BYTES) return `The video is over the ${VR_MAX_BYTES / 1048576} MB limit.`;
  if (!Number.isFinite(durationS) || durationS < 1) return 'The video is too short.';
  const max = clampSeconds(maxSeconds);
  if (durationS > max + 3) return `The video is longer than the ${max} seconds this page allows.`;
  return '';
}

/** Why the camera is unavailable, in words a visitor understands. */
export function cameraProblem(err, { hasMediaDevices = !!globalThis.navigator?.mediaDevices?.getUserMedia, hasRecorder = typeof globalThis.MediaRecorder === 'function' } = {}) {
  if (!hasMediaDevices || !hasRecorder) return 'This browser cannot record video here. You can choose a video file to send instead.';
  const name = err?.name || '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Camera or microphone permission was blocked. Allow it in your browser, or choose a video file to send instead.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No camera or microphone was found. You can choose a video file to send instead.';
  if (name === 'NotReadableError') return 'Your camera or microphone is being used by another app. Close it and try again, or choose a video file instead.';
  return 'Could not start the camera. You can choose a video file to send instead.';
}

function env() {
  // Next inlines NEXT_PUBLIC_* at build time; the anon key is public by design (the page sends it like the lead form does).
  return { url: String(process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, ''), key: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '' };
}

/**
 * Send a visitor's reply through the video-response edge function (the only way in). Returns { ok, error }.
 * Nothing is sent unless consent is true.
 */
export async function submitVideoResponse({ pageId, contactId = null, blob, durationS, consent, consentText, name = '', email = '', maxSeconds }, { url, key, fetchImpl = fetch } = env()) {
  if (!consent) return { ok: false, error: 'Please tick the consent box before sending.' };
  const problem = takeProblem({ size: blob?.size, durationS, mime: blob?.type, maxSeconds });
  if (problem) return { ok: false, error: problem };
  if (!url || !key) return { ok: false, error: 'Video replies are not available right now.' };
  const form = new FormData();
  form.set('pageId', String(pageId || ''));
  if (contactId) form.set('contactId', String(contactId));
  form.set('durationS', String(Math.round(durationS * 10) / 10));
  form.set('consent', 'true');
  form.set('consentText', String(consentText || VR_DEFAULT_CONSENT).slice(0, 500));
  if (name) form.set('name', String(name).slice(0, 120));
  if (email) form.set('email', String(email).slice(0, 254));
  const ext = baseMime(blob.type) === 'video/mp4' ? 'mp4' : 'webm';
  form.set('file', blob, `reply.${ext}`);
  try {
    const res = await fetchImpl(`${url}/functions/v1/video-response`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}` }, body: form });
    const body = await res.json().catch(() => ({}));
    return res.ok && body.ok ? { ok: true, error: null, id: body.id } : { ok: false, error: body.error || `Could not send (HTTP ${res.status}).` };
  } catch (err) {
    return { ok: false, error: err?.message || 'Could not send. Check your connection and try again.' };
  }
}

/** Keys a lead's answers can be matched on: personal link id or lower-cased email. */
export function repliedKeys(replies) {
  const ids = new Set(); const emails = new Set();
  for (const r of replies || []) { if (r.contact_id) ids.add(r.contact_id); if (r.email) emails.add(String(r.email).toLowerCase()); }
  return { ids, emails };
}

/** The scoring answer key and value a lead gets when it sent a video reply (rule: video_reply equals yes). */
export const VIDEO_REPLY_KEY = 'video_reply';
/** True when a lead (by personal link id or e-mail address) sent a video reply. */
export function leadHasVideoReply(lead, keys) {
  if (!keys) return false;
  if (lead?.contactId && keys.ids.has(lead.contactId)) return true;
  const email = Object.entries(lead?.answers || {}).find(([k, v]) => /^e-?mail$/i.test(k.replace(/[_\s]+/g, '')) && v);
  return !!(email && keys.emails.has(String(email[1]).toLowerCase()));
}
