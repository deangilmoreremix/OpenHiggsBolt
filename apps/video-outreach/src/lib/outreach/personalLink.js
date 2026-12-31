// apps/video-outreach/src/lib/outreach/personalLink.js
//
// Which address a prospect is sent. Pure; it only READS the personal-page review state (pageShare.js) and never changes an approval or a status.
//
//   publishedLinkLookup(draft)       Map(contact id -> published page address), built ONCE per batch (a review, a render, an export)
//   publishedPageUrl(draft, link)    the prospect's own landing page (/p/<page id>?c=<contact id>, plus the player parameters of their /watch/ link) once it is approved AND published, else ''
//   withPreviewThumb(url, link)      a plain /watch/ link plus the prospect's own thumbnail address (`thumb`), so the social preview of THEIR link shows their picture
import { cleanProspectPage } from './prospectPage.js';
import { shareImageFor } from './thumb/link.js';
import { isPlayerParam } from './landingPage.js';

// The campaign-player parameters of a prospect's own /watch/ link that their published /p/ page re-adds so its embedded player (outreachPlayerSrc) still plays THEIR greeting and
// website background: name and company tokens, the website, job title, and the image tokens with their crop focus / brightness. Only the EXPLICIT names in isPlayerParam
// (landingPage.js) are copied; `email` and every other field (returnUrl, nextUrl, ...) never is. The player's contact id `c` travels as `pc`, because on a /p/ page `c` is the
// page's own contact (the page variant), not the outreach contact the player needs.
const PLAYER_ID = /^[A-Za-z0-9_-]{1,80}$/;

/** The page address plus the player parameters of the prospect's original link (`link.link`). Anything not recognised is left out; the page's own parameters are never replaced. */
export function withPlayerParams(pageUrl, link) {
  let from;
  try { from = new URL(String(link?.link || '')).searchParams; } catch { return pageUrl; }
  let url;
  try { url = new URL(pageUrl); } catch { return pageUrl; }
  for (const [k, v] of from) {
    if (!v) continue;
    if (k === 'c') { if (PLAYER_ID.test(v) && !url.searchParams.has('pc')) url.searchParams.set('pc', v); continue; }
    if (isPlayerParam(k) && !url.searchParams.has(k)) url.searchParams.set(k, v.slice(0, 2048));
  }
  return url.toString();
}

/** True when at least one contact's stored page is marked published. Reads raw fields only, so a campaign with no published page exits before any contact is cleaned. */
const anyPublished = (draft) => {
  const contacts = draft?.contacts;
  if (!Array.isArray(contacts)) return false;
  for (let i = 0; i < contacts.length; i += 1) if (contacts[i]?.page?.status === 'published') return true;
  return false;
};

/**
 * Every prospect's published personal link, resolved ONCE: Map(contact id -> https page address). A page is in it only when it is published AND ticked by a person AND still up to
 * date (its thumbnail is the prospect's current one); a draft, an approved-but-unpublished page, an out-of-date page and a non-https address never are. A prospect not in the map
 * keeps their usual link. Build it once per batch (one review, one render, one export) and pass it to publishedPageUrl, so per-prospect resolution is one map lookup instead of a scan of
 * every contact and every link. A campaign with no published page returns an empty map before anything is cleaned. It is never cached across calls, so it cannot outlive an unpublish.
 * @returns {Map<string,string>}
 */
export function publishedLinkLookup(draft) {
  const out = new Map();
  if (!anyPublished(draft)) return out;
  const links = new Map();
  for (const l of Array.isArray(draft?.campaign?.links) ? draft.campaign.links : []) { const k = String(l?.contactId); if (!links.has(k)) links.set(k, l); }
  const seen = new Set();
  for (const c of draft.contacts) {
    const id = String(c?.id);
    if (seen.has(id)) continue;   // the first contact with an id decides, as before
    seen.add(id);
    if (c?.page?.status !== 'published') continue;
    const page = cleanProspectPage(c.page);
    if (!page || page.status !== 'published' || !page.url) continue;
    const rev = draft?.pageReview?.[id] || null;
    if (!rev?.approvedAt || String(rev.thumbnailUrl || '') !== shareImageFor(links.get(id) || null)) continue;   // not ticked, or out of date
    if (/^https:\/\//i.test(page.url)) out.set(id, withPlayerParams(page.url, links.get(id)));
  }
  return out;
}

/**
 * The address a prospect is sent once their personal landing page is PUBLISHED, else '' (the caller keeps the /watch/ link exactly as before). Only a page that is published AND
 * ticked by a person AND still up to date (its thumbnail is the prospect's current one) counts: a draft, an approved-but-unpublished page and an out-of-date page never do.
 * `link` is the prospect's campaign link ({ contactId }). `lookup` is publishedLinkLookup(draft): pass it when resolving many prospects; left out, it is built for this one call
 * (and costs a single pass over the contacts, nothing more, when no page is published).
 */
export function publishedPageUrl(draft, link, lookup) {
  const id = String(link?.contactId ?? '');
  if (!id) return '';
  if (!lookup && !anyPublished(draft)) return '';
  return (lookup || publishedLinkLookup(draft)).get(id) || '';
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
