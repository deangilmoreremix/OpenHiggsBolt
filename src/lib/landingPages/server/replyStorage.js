/**
 * Clean-up of a page's stored video replies (private bucket, one folder per page) when the page is deleted.
 */
import { REPLY_BUCKET, REPLY_LEGACY_BUCKET } from '../videoReply.js';

const PAGE_SIZE = 100;
const MAX_ROUNDS = 500;   // 50,000 files; a hard stop so a misbehaving storage API can never loop forever

/**
 * Removes every object under `<pageId>/` in the replies bucket. Never throws: it returns { removed, warning } where `warning`
 * is a plain sentence when some files may remain (listing or removing failed), so the caller can still delete the page.
 * Each round lists the first page of what is left and removes it, so removal never shifts an offset.
 */
export async function removePageReplies(db, pageId) {
  let removed = 0;
  try {
    for (const name of [REPLY_BUCKET, REPLY_LEGACY_BUCKET]) removed += await sweepBucket(db.storage.from(name), pageId);
    return { removed };
  } catch (e) {
    const reason = e?.message || String(e);
    console.warn(`[landing-pages] could not remove the video replies of page ${pageId}:`, reason);
    return { removed, warning: `The page was deleted, but some of its stored video replies could not be removed (${reason}).` };
  }
}

async function sweepBucket(bucket, pageId) {
  let removed = 0;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const { data, error } = await bucket.list(pageId, { limit: PAGE_SIZE, offset: 0 });
    if (error) throw error;
    const names = (data || []).filter((o) => o && o.name).map((o) => `${pageId}/${o.name}`);
    if (!names.length) return removed;
    const res = await bucket.remove(names);
    if (res?.error) throw res.error;
    removed += names.length;
    if ((data || []).length < PAGE_SIZE) return removed;
  }
  throw new Error('too many files to remove in one go');
}
