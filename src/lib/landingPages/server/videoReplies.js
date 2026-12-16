/**
 * Owner side of "Video response request" (VP video replies): list, mark, open and delete the recordings visitors sent to a page.
 * Same shape as drafts.js: every function takes a service-role Supabase client (`db`) and the Clerk user id, resolves the page
 * through getOwnedPage (another user's page id is a plain 404) and filters every query by clerk_user_id.
 *
 * Visitors never reach this file: their recordings arrive through the video-response edge function (supabase/functions/
 * video-response), which writes the file to the PRIVATE bucket and the row to landing_page_video_responses
 * (migration 20261216120000_page_video_responses.sql). The browser never reads the bucket: a video is opened through a signed
 * link made at the moment of the click (it expires after SIGNED_URL_SECONDS).
 */
import { HttpError, getOwnedPage } from './pages.js';

export const VR_BUCKET = 'page-video-responses';
export const SIGNED_URL_SECONDS = 120;
export const REPLY_STATUSES = Object.freeze(['new', 'seen', 'archived']);
const REPLY_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PAGE_ID = /^[A-Za-z0-9_-]{8,32}$/;
const COLUMNS = 'id, page_id, contact_id, storage_path, mime, duration_s, size_bytes, consent_at, name, email, status, created_at';

// PostgREST / Postgres codes for "the table is not there": the migration has not been applied yet.
const MISSING = new Set(['42P01', 'PGRST205', 'PGRST200']);
function dbFail(error, fallback) {
  if (!error) return;
  if (MISSING.has(error.code) || /does not exist|schema cache/i.test(String(error.message || ''))) throw new HttpError(503, 'VIDEO_REPLIES_UNAVAILABLE', 'Video replies are not available yet');
  throw new HttpError(500, 'DB_ERROR', fallback || 'Could not reach the video replies');
}

/** Same rule as isSafePath in the edge function: only a file inside the page's own folder can be signed or removed. */
export const isSafeReplyPath = (path, pageId) => typeof path === 'string' && PAGE_ID.test(pageId) && path.startsWith(`${pageId}/`) && /^[A-Za-z0-9_-]{8,32}\/[a-z0-9]{8,32}\.(webm|mp4)$/.test(path);

const publicRow = ({ storage_path: _path, ...row }) => { void _path; return row; }; // the storage path stays on the server

async function ownedReply(db, userId, pageId, replyId) {
  await getOwnedPage(db, userId, pageId);
  if (!REPLY_ID.test(String(replyId || ''))) throw new HttpError(404, 'NOT_FOUND', 'Reply not found');
  const { data, error } = await db.from('landing_page_video_responses').select(COLUMNS).eq('id', replyId).eq('page_id', pageId).eq('clerk_user_id', userId).maybeSingle();
  dbFail(error);
  if (!data || !isSafeReplyPath(data.storage_path, data.page_id)) throw new HttpError(404, 'NOT_FOUND', 'Reply not found');
  return data;
}

/** The owner's replies for one page, newest first. */
export async function listReplies(db, userId, pageId) {
  await getOwnedPage(db, userId, pageId);
  const { data, error } = await db.from('landing_page_video_responses').select(COLUMNS).eq('page_id', pageId).eq('clerk_user_id', userId).order('created_at', { ascending: false }).limit(500);
  dbFail(error, 'Could not load video replies');
  return (data || []).map(publicRow);
}

/** New / seen / archived. Nothing else about a reply can be changed. */
export async function setReplyStatus(db, userId, pageId, replyId, status) {
  if (!REPLY_STATUSES.includes(status)) throw new HttpError(400, 'BAD_STATUS', 'Unknown status');
  await ownedReply(db, userId, pageId, replyId);
  const { error } = await db.from('landing_page_video_responses').update({ status }).eq('id', replyId).eq('clerk_user_id', userId);
  dbFail(error, 'Could not update the reply');
  return { id: replyId, status };
}

/** A short-lived signed link to the one file the reply names. */
export async function signReply(db, userId, pageId, replyId) {
  const row = await ownedReply(db, userId, pageId, replyId);
  const { data, error } = await db.storage.from(VR_BUCKET).createSignedUrl(row.storage_path, SIGNED_URL_SECONDS);
  if (error || !data?.signedUrl) throw new HttpError(500, 'SIGN_FAILED', 'Could not open the video.');
  return { url: data.signedUrl, expiresIn: SIGNED_URL_SECONDS };
}

/** Deletes the file first, then the row; the row is kept when the file could not be removed. */
export async function deleteReply(db, userId, pageId, replyId) {
  const row = await ownedReply(db, userId, pageId, replyId);
  const rm = await db.storage.from(VR_BUCKET).remove([row.storage_path]);
  if (rm.error) throw new HttpError(500, 'FILE_NOT_DELETED', 'Could not delete the video file, so the reply was kept.');
  const { error } = await db.from('landing_page_video_responses').delete().eq('id', replyId).eq('clerk_user_id', userId);
  dbFail(error, 'The file was deleted but the row could not be removed. Try again.');
}
