// src/lib/outreach/thumb/link.js
//
// Thumbnail-to-page link: a prospect's link keeps WHICH thumbnail was made for them and WHERE it points (their video page), as plain data
// on `draft.campaign.links[i].thumbRef`. The Video Page's share preview (the picture shown when the page address is pasted into a chat or
// email) can then use the same thumbnail, and an email can show the thumbnail linked to the page. Pure data: nothing is uploaded here.

const https = (u) => { try { const x = new URL(String(u ?? '').trim()); return x.protocol === 'https:' && !x.username && !x.password ? x.toString() : ''; } catch { return ''; } };
const isGif = (u) => /\.gif(\?|#|$)/i.test(String(u || ''));

/** Build the reference stored on a prospect's link. Anything that is not a plain https address is dropped. */
export function thumbnailRef({ thumbnailUrl = '', stillUrl = '', pageUrl = '', variantId = '', layout = '', quality = null, now = Date.now() } = {}) {
  const url = https(thumbnailUrl); const still = https(stillUrl) || (isGif(url) ? '' : url);
  return {
    thumbnailUrl: url, stillUrl: still, pageUrl: https(pageUrl),
    variantId: String(variantId || '').slice(0, 20), layout: String(layout || '').slice(0, 30),
    quality: quality ? { score: Math.round(quality.score ?? 0), problems: quality.issues?.filter((i) => i.level === 'error').length || 0, suggestions: quality.issues?.filter((i) => i.level !== 'error').length || 0 } : null,
    madeAt: now,
  };
}

/** A copy of `link` with the thumbnail and its page reference set (the classic fields thumbnailUrl/stillUrl are kept in step, as the email code reads them). */
export function attachThumbnailRef(link, ref) {
  const r = ref || {};
  return { ...link, thumbnailUrl: r.thumbnailUrl || link.thumbnailUrl || '', stillUrl: r.stillUrl || link.stillUrl || r.thumbnailUrl || '', thumbRef: { ...r, pageUrl: r.pageUrl || https(link.pageLink) || '' } };
}

/** The picture for a share preview: a still (JPEG), never an animated GIF (chat and social previews do not animate it, and some reject it). */
export function shareImageFor(link) {
  const r = link?.thumbRef || {};
  const candidates = [r.stillUrl, link?.stillUrl, r.thumbnailUrl, link?.thumbnailUrl].map(https);
  return candidates.find((u) => u && !isGif(u)) || '';
}

/** The page address a thumbnail leads to: the prospect's own video page when there is one, else their personal player link. */
export const targetPageFor = (link) => https(link?.pageLink) || https(link?.thumbRef?.pageUrl) || https(link?.link) || '';

/** Everything a Video Page needs for its share preview. Texts are plain strings (the page escapes them). */
export function sharePreviewFor(link, { title = '', description = '' } = {}) {
  return { url: targetPageFor(link), image: shareImageFor(link), title: String(title).slice(0, 90), description: String(description).slice(0, 200), imageWidth: 960, imageHeight: 540 };
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Open Graph / Twitter card meta tags for a share preview (escaped). Empty when there is no image. */
export function previewMetaTags(p) {
  if (!p?.image) return '';
  const tags = [['og:type', 'video.other'], ['og:image', p.image], ['og:image:width', p.imageWidth], ['og:image:height', p.imageHeight], ['og:title', p.title], ['og:description', p.description], ['og:url', p.url], ['twitter:card', 'summary_large_image'], ['twitter:image', p.image]]
    .filter(([, v]) => v !== '' && v != null);
  return tags.map(([k, v]) => `<meta property="${k}" content="${esc(v)}">`).join('\n');
}

/** Links that have a thumbnail made, but no page to open yet (or the reverse): for a plain "ready to send" check. */
export function linkProblems(link) {
  const out = [];
  if (!(link?.thumbRef?.thumbnailUrl || link?.thumbnailUrl)) out.push('No thumbnail yet.');
  if (!targetPageFor(link)) out.push('The thumbnail has no page to open.');
  if (link?.thumbRef?.quality?.problems) out.push(`The thumbnail has ${link.thumbRef.quality.problems} problem${link.thumbRef.quality.problems === 1 ? '' : 's'} to fix.`);
  return out;
}
