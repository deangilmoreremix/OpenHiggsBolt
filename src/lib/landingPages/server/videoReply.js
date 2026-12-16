/**
 * Server side of video replies. A visitor of a PUBLISHED page sends one recorded answer; it is stored in a private bucket
 * (one folder per page) and saved as an ordinary lead of that page whose `VIDEO REPLY` answer holds the file's path, so it shows
 * up in the existing Leads tab, CSV, alerts and webhooks. Only the page owner can get a short-lived link to play it.
 */
import { randomUUID } from 'node:crypto';
import { HttpError } from './errors.js';
import { getPublishedPage, getOwnedPage, submitLead, validPageId } from './pages.js';
import { REPLY_KEY, REPLY_BUCKET, REPLY_MAX_BYTES, checkReply, replyBaseMime, replyPath, isReplyPathOf } from '../videoReply.js';

const bad = (code, message) => new HttpError(400, code, message);
const SIGNED_SECONDS = 600;

/** The first bytes must really be the container the Content-Type claims (a renamed file is refused). */
export function sniffReply(bytes, mime) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  const base = replyBaseMime(mime);
  if (base === 'video/webm') return b.length > 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
  if (base === 'video/mp4') return b.length > 12 && String.fromCharCode(b[4], b[5], b[6], b[7]) === 'ftyp';
  return false;
}

const text = (v, n) => (typeof v === 'string' ? v.trim().replace(/[\u0000-\u001f]/g, ' ').slice(0, n) : '');

/**
 * @param {any} db service-role client
 * @param {string} pageKey page id or custom link name
 * @param {{ bytes: Uint8Array, mime: string, contactId?: string|null, name?: string, email?: string, message?: string, submissionId?: string, attribution?: any }} reply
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
  const path = replyPath(page.id, randomUUID(), mime);
  const up = await db.storage.from(REPLY_BUCKET).upload(path, reply.bytes, { contentType: mime, upsert: false });
  if (up?.error) throw new HttpError(500, 'UPLOAD_FAILED', 'Could not save your video. Please try again.');
  const data = { [REPLY_KEY]: path, message: text(reply.message, 400) || 'Video reply' };
  const name = text(reply.name, 120); if (name) data.name = name;
  if (email) data.email = email;
  try {
    const saved = await submitLead(db, page.id, reply.contactId || null, data, 'lead-form', { submissionId: reply.submissionId, attribution: reply.attribution });
    // A retry of the same send stores nothing new, so the file just uploaded would be an orphan.
    if (saved.status !== 'stored') await db.storage.from(REPLY_BUCKET).remove([path]).catch(() => {});
    return { ...saved, path };
  } catch (err) {
    await db.storage.from(REPLY_BUCKET).remove([path]).catch(() => {});
    throw err;
  }
}

/** A 10-minute link for the OWNER of the page to play one reply. The path must belong to this page's folder. */
export async function signVideoReply(db, userId, pageId, path) {
  if (!validPageId(pageId)) throw bad('BAD_PAGE', 'Bad page id');
  await getOwnedPage(db, userId, pageId);
  if (!isReplyPathOf(pageId, path)) throw bad('BAD_PATH', 'Unknown video');
  const { data, error } = await db.storage.from(REPLY_BUCKET).createSignedUrl(path, SIGNED_SECONDS);
  if (error || !data?.signedUrl) throw new HttpError(404, 'NOT_FOUND', 'That video is no longer available');
  return { url: data.signedUrl, expiresIn: SIGNED_SECONDS };
}
