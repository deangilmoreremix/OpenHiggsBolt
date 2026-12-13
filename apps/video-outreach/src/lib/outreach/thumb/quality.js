// src/lib/outreach/thumb/quality.js
//
// The thumbnail quality check: plain-language warnings before a thumbnail goes into an email. Pure functions over what the
// renderer reports (colours, the fitted text, the pictures' sizes and where things were drawn). Nothing is fetched here.
//
// Levels: 'error' = fix this before sending (the thumbnail would look broken or be unreadable); 'warn' = worth a look.

const HEX = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i;

/** [r,g,b] 0..255 from "#rrggbb" or "#rgb", or null. */
export function parseHex(hex) {
  const m = HEX.exec(String(hex || '').trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

/** WCAG relative luminance of an [r,g,b] colour. */
export function luminance([r, g, b]) {
  const lin = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast ratio (1 to 21) between two hex colours; null when either is not a colour. */
export function contrastRatio(a, b) {
  const ca = parseHex(a); const cb = parseHex(b);
  if (!ca || !cb) return null;
  const la = luminance(ca); const lb = luminance(cb);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Blend `fg` over `bg` at `alpha` (hex in, hex out): the banner is drawn at 86% over the picture, so text is judged on the blend. */
export function blendHex(fg, bg, alpha) {
  const f = parseHex(fg); const b = parseHex(bg);
  if (!f || !b) return fg;
  const out = f.map((v, i) => Math.round(v * alpha + b[i] * (1 - alpha)));
  return `#${out.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** The nearest of black/white that reads on a colour. */
export const readableOn = (hex) => ((contrastRatio('#ffffff', hex) || 0) >= (contrastRatio('#000000', hex) || 0) ? '#ffffff' : '#000000');

export const MIN_SOURCE = Object.freeze({ width: 640, height: 360 }); // below this a picture is too small for a 960x540 thumbnail
export const MAX_UPSCALE = 1.8; // a picture enlarged more than this looks soft
export const SAFE_MARGIN = 0.04; // text and logos stay this far (share of width/height) from the edge: email apps and phones crop

const rectInside = (r, W, H, m) => r.x >= W * m - 0.5 && r.y >= H * m - 0.5 && r.x + r.w <= W * (1 - m) + 0.5 && r.y + r.h <= H * (1 - m) + 0.5;
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * @param {object} i
 *   width, height          the thumbnail's size
 *   textColor, bannerColor hex colours of the words and the plate behind them (the plate is drawn at `bannerAlpha`)
 *   backdrop               hex colour behind the plate (the average colour of the picture, if known; else mid-grey)
 *   text                   the words; `fit` = the result of fitText (lines, size, truncated, fits)
 *   textRect, logoRect, playRect, durationRect   boxes {x,y,w,h} where things were drawn (any may be missing)
 *   images                 [{ role:'website'|'product'|'service'|'logo'|'presenter'|'background', requested:boolean, loaded:boolean, w, h, box:{w,h}, upscale }]
 * @returns {{ ok:boolean, score:number, issues:{ id:string, level:'error'|'warn', message:string }[] }}
 */
export function checkThumbnailQuality(i = {}) {
  const issues = [];
  const add = (id, level, message) => issues.push({ id, level, message });
  const W = i.width || 960; const H = i.height || 540;

  // 1. Text contrast.
  if (i.text) {
    const plate = i.bannerColor ? blendHex(i.bannerColor, i.backdrop || '#808080', i.bannerAlpha ?? 0.86) : (i.backdrop || '#808080');
    const ratio = contrastRatio(i.textColor || '#ffffff', plate);
    if (ratio !== null) {
      if (ratio < 3) add('contrast', 'error', `The words are hard to read: the text colour is too close to the banner colour (contrast ${ratio.toFixed(1)}:1, aim for at least 4.5:1). Pick a lighter or darker text colour.`);
      else if (ratio < 4.5) add('contrast', 'warn', `The words are readable but not crisp (contrast ${ratio.toFixed(1)}:1, aim for 4.5:1 or more). A stronger text or banner colour would help.`);
    }
    // 2. Overflow / fit.
    if (i.fit) {
      if (i.fit.truncated) add('overflow', 'warn', 'The line is too long for the thumbnail, so it was shortened with "…". Use fewer words, or a shorter company name.');
      else if (i.fit.fits === false) add('overflow', 'error', 'The words do not fit the thumbnail. Use fewer words.');
      else if (i.fit.shrunk && i.fit.size < 22) add('small-text', 'warn', `The words had to be made small (${i.fit.size}px) to fit. On a phone they may be hard to read. Use fewer words.`);
    }
    // 3. Safe area.
    if (i.textRect && !rectInside(i.textRect, W, H, SAFE_MARGIN)) add('safe-area', 'warn', 'The words come close to the edge of the picture. Some email apps and phones crop the edges, so part of them could be cut off.');
    if (i.textRect && i.playRect && overlap(i.textRect, i.playRect)) add('text-over-play', 'warn', 'The words overlap the play button. Shorten the line or move the button.');
    if (i.textRect && i.durationRect && overlap(i.textRect, i.durationRect)) add('text-over-duration', 'warn', 'The words overlap the time badge.');
  }
  if (i.logoRect && !rectInside(i.logoRect, W, H, SAFE_MARGIN / 2)) add('logo-safe-area', 'warn', 'The logo sits very near the edge and may be cut off in some email apps.');
  if (i.logoRect && i.textRect && overlap(i.logoRect, i.textRect)) add('logo-overlap', 'warn', 'The logo and the words overlap.');

  // 4. Pictures: missing, too small, too soft.
  for (const img of i.images || []) {
    const label = { website: 'website picture', product: 'product picture', service: 'service picture', logo: 'logo', presenter: 'video frame', background: 'background picture' }[img.role] || 'picture';
    if (img.requested && !img.loaded) {
      add(`missing-${img.role}`, img.role === 'logo' || img.role === 'background' ? 'warn' : 'error',
        img.role === 'logo' ? 'No logo could be loaded for this prospect, so the thumbnail has none.' : `The ${label} could not be loaded, so it is missing from the thumbnail. Check the address, or choose another picture.`);
      continue;
    }
    if (!img.loaded) continue;
    if (img.role !== 'logo' && (img.w < MIN_SOURCE.width * 0.5 || img.h < MIN_SOURCE.height * 0.4)) {
      add(`tiny-${img.role}`, 'error', `The ${label} is very small (${img.w}×${img.h}px) and will look blurry. Choose a larger picture (at least ${MIN_SOURCE.width}×${MIN_SOURCE.height}px).`);
    } else if (img.upscale && img.upscale > MAX_UPSCALE && img.role !== 'logo') {
      add(`soft-${img.role}`, 'warn', `The ${label} is enlarged ${img.upscale.toFixed(1)}× to fill its space, so it may look soft. A bigger picture would be sharper.`);
    } else if (img.role === 'logo' && img.upscale && img.upscale > 3) {
      add('soft-logo', 'warn', 'The logo is small and may look blurry. Use a larger logo file.');
    }
  }
  if (W < 600 || H < 300) add('resolution', 'error', `The thumbnail itself is only ${W}×${H}px. Use at least 600×338 so it stays sharp on high-resolution screens.`);

  const errors = issues.filter((x) => x.level === 'error').length;
  const warns = issues.length - errors;
  return { ok: errors === 0, score: Math.max(0, 100 - errors * 30 - warns * 10), issues };
}

/** One sentence for a list of issues ("2 problems, 1 suggestion") for a table cell. */
export function qualitySummary(result) {
  if (!result) return '';
  const e = result.issues.filter((x) => x.level === 'error').length; const w = result.issues.length - e;
  if (!e && !w) return 'Looks good';
  return [e ? `${e} problem${e === 1 ? '' : 's'} to fix` : '', w ? `${w} suggestion${w === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ');
}
