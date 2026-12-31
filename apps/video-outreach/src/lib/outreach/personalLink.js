// apps/video-outreach/src/lib/outreach/personalLink.js
//
// Which address a prospect is sent. Pure; it only READS the personal-page review state (pageShare.js) and never changes an approval or a status.
//
//   publishedPageUrl(draft, link)    the prospect's own landing page (/p/<page id>?c=<contact id>) once it is approved AND published, else ''
//   withPreviewThumb(url, link)      a plain /watch/ link plus the prospect's own thumbnail address (`thumb`), so the social preview of THEIR link shows their picture
import { pageReviewRows } from './pageShare.js';
import { shareImageFor } from './thumb/link.js';

/**
 * The address a prospect is sent once their personal landing page is PUBLISHED, else '' (the caller keeps the /watch/ link exactly as before). Only a page that is published AND
 * ticked by a person AND still up to date (its thumbnail is the prospect's current one) counts: a draft, an approved-but-unpublished page and an out-of-date page never do.
 * `link` is the prospect's campaign link ({ contactId }).
 */
export function publishedPageUrl(draft, link) {
  const id = String(link?.contactId ?? '');
  if (!id) return '';
  const row = pageReviewRows(draft).find((r) => r.id === id);
  if (!row || !row.approved || row.pageStatus !== 'published' || !row.pageUrl) return '';
  return /^https:\/\//i.test(row.pageUrl) ? row.pageUrl : '';
}

/**
 * A /watch/ link with the prospect's own thumbnail address added as `thumb` (the page host reads it for og:image / twitter:image and accepts it only from its own storage). Only a
 * plain /watch/ link of a prospect with an https, non-GIF still gets it; any other link (a /p/ landing page, a link that already has `thumb`, no thumbnail) is returned exactly as it was.
 */
export function withPreviewThumb(url, link) {
  const image = shareImageFor(link);
  if (!image || typeof url !== 'string') return url;
  try {
    const u = new URL(url);
    if (!/^\/watch\/[A-Za-z0-9_-]{8,32}\/?$/.test(u.pathname) || u.searchParams.has('thumb')) return url;
    u.searchParams.set('thumb', image);
    return u.toString();
  } catch { return url; }
}
