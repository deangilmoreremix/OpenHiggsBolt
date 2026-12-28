// src/lib/outreach/thumb/compose.js
//
// The composed thumbnail renderer: draws any layout from layouts.js with brand fonts, automatic text fitting, picture cropping with a focal point,
// and reports what it drew so the quality check (quality.js) can judge it. It only calls the 2D-context API, so it works on a normal canvas, on an
// OffscreenCanvas inside a Web Worker, and on a fake context in tests. Pictures can be images, ImageBitmaps, canvases or video elements.
//
// The classic thumbnail (thumbnail.js drawThumbnail) is untouched; this is used when a prospect has a product/service picture, a brand font
// or a layout other than the classic two. The play button and time badge are the ones from thumbnail.js (passed in as `draw`) so they stay identical.
import { fitText } from './fitText.js';
import { drawFitted, fitRects, sizeOf, upscaleFactor } from './cropMath.js';
import { canvasFont, fontById, DEFAULT_FONT_ID } from './fonts.js';
import { computeLayout, logoPlacement, playPlacement, durationPlacement } from './layouts.js';
import { checkThumbnailQuality } from './quality.js';

const roundRect = (ctx, r, radius) => {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(r.x, r.y, r.w, r.h, radius); else ctx.rect(r.x, r.y, r.w, r.h);
};

function averageColor(ctx, r) {
  try {
    const x = Math.max(0, Math.floor(r.x)); const y = Math.max(0, Math.floor(r.y));
    const d = ctx.getImageData(x, y, Math.max(1, Math.floor(r.w)), Math.max(1, Math.floor(r.h))).data;
    let R = 0; let G = 0; let B = 0; let n = 0;
    for (let i = 0; i < d.length; i += 16) { R += d[i]; G += d[i + 1]; B += d[i + 2]; n += 1; }
    if (!n) return null;
    const h = (v) => Math.round(v / n).toString(16).padStart(2, '0');
    return `#${h(R)}${h(G)}${h(B)}`;
  } catch { return null; }
}

/**
 * Draw one composed thumbnail.
 * @param {*} ctx 2D context of a width×height canvas
 * @param {object} s
 *   layout, width, height
 *   frame                the presenter's video frame (or null)
 *   site                 website screenshot (or null); image  = product/service picture (or null); logo = company logo (or null)
 *   imageRole            'product' | 'service' (names the picture in the quality report)
 *   requested            { site, image, logo } booleans: pictures that were asked for (so a failed load is reported as missing)
 *   imageFit             'cover' | 'contain'; imageFocal {x,y}; presenterFocal {x,y}
 *   text, textColor, bannerColor
 *   fontId               a font id from fonts.js (the family must already be loaded; if not, the canvas falls back down the font stack)
 *   play, duration, seconds, progress   as in thumbnail.js
 *   draw                 { play(ctx,cx,cy,r,play), duration(ctx,label,w,h,opts), durationLabel(seconds) }: the shared drawing helpers from thumbnail.js
 * @returns {{ layout, fit, rects, quality }}
 */
export function drawComposedThumbnail(ctx, s) {
  const W = s.width; const H = s.height;
  const font = fontById(s.fontId || DEFAULT_FONT_ID);
  const report = { images: [] };
  ctx.fillStyle = '#0b0b0f';
  ctx.fillRect(0, 0, W, H);

  const logoSize = s.logo ? sizeOf(s.logo) : null;
  const logoP = logoSize?.w ? logoPlacement(logoSize, W, H) : null;
  const L = computeLayout(s.layout, W, H, { logoTakes: logoP?.takes || 0 });

  // Background (website) and the product/service picture.
  const progress = Math.max(0, Math.min(1, s.progress || 0));
  if (L.background) {
    const sz = s.site ? sizeOf(s.site) : null;
    if (s.site && sz.w) {
      // A website scrolls a little in animated thumbnails, like the classic look.
      const k = Math.max(W / sz.w, H / sz.h);
      const overflow = Math.max(0, sz.h * k - H);
      ctx.drawImage(s.site, (W - sz.w * k) / 2, -Math.min(overflow, H * 0.4) * progress, sz.w * k, sz.h * k);
      report.images.push({ role: 'website', requested: true, loaded: true, w: sz.w, h: sz.h, upscale: k });
    } else report.images.push({ role: 'website', requested: s.requested?.site !== false, loaded: false });
  }
  if (L.image) {
    const role = s.imageRole === 'service' ? 'service' : 'product';
    const sz = s.image ? sizeOf(s.image) : null;
    if (s.image && sz.w) {
      if (s.imageFit === 'contain') {
        // A neutral plate behind a picture that does not fill its space (cut-out product photos).
        ctx.fillStyle = '#f4f5f7'; ctx.fillRect(L.image.x, L.image.y, L.image.w, L.image.h);
      }
      ctx.save();
      ctx.beginPath(); ctx.rect(L.image.x, L.image.y, L.image.w, L.image.h); ctx.clip();
      drawFitted(ctx, s.image, L.image, { fit: s.imageFit === 'contain' ? 'contain' : 'cover', focal: s.imageFocal });
      ctx.restore();
      report.images.push({ role, requested: true, loaded: true, w: sz.w, h: sz.h, upscale: upscaleFactor(sz.w, sz.h, L.image, { fit: s.imageFit === 'contain' ? 'contain' : 'cover', focal: s.imageFocal }) });
    } else {
      ctx.fillStyle = '#1b1d24'; ctx.fillRect(L.image.x, L.image.y, L.image.w, L.image.h);
      report.images.push({ role, requested: s.requested?.image !== false, loaded: false });
    }
  }

  // The presenter.
  const P = L.presenter;
  if (s.frame && sizeOf(s.frame).w) {
    ctx.save();
    if (L.presenterShape === 'circle') { ctx.beginPath(); ctx.arc(P.x + P.w / 2, P.y + P.h / 2, P.w / 2, 0, Math.PI * 2); ctx.closePath(); ctx.clip(); }
    else if (L.presenterShape === 'rounded') { roundRect(ctx, P, Math.round(P.h * 0.08)); ctx.clip(); }
    else { ctx.beginPath(); ctx.rect(P.x, P.y, P.w, P.h); ctx.clip(); }
    drawFitted(ctx, s.frame, P, { fit: 'cover', focal: s.presenterFocal || { x: 0.5, y: 0.38 } });
    ctx.restore();
    if (L.presenterShape !== 'full') {
      ctx.lineWidth = Math.max(2, H / 90); ctx.strokeStyle = '#fff';
      if (L.presenterShape === 'circle') { ctx.beginPath(); ctx.arc(P.x + P.w / 2, P.y + P.h / 2, P.w / 2, 0, Math.PI * 2); ctx.stroke(); }
      else { roundRect(ctx, P, Math.round(P.h * 0.08)); ctx.stroke(); }
    }
    report.images.push({ role: 'presenter', requested: true, loaded: true, ...sizeOf(s.frame), upscale: upscaleFactor(...Object.values(sizeOf(s.frame)), P, { fit: 'cover' }) });
  } else if (L.presenterShape === 'full' || s.frame) {
    report.images.push({ role: 'presenter', requested: true, loaded: false });
  }

  // Darken behind the words so they stay readable over a busy picture.
  const T = L.text;
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.55);
  g.addColorStop(0, 'rgba(0,0,0,0.82)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  if (L.layout === 'split-product' || L.layout === 'split-service') { ctx.beginPath(); ctx.rect(P.x, P.y, P.w, P.h); ctx.clip(); }
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H * 0.55);
  ctx.restore();

  // Logo plate.
  const rects = { logo: null, text: null, plate: null, play: null, duration: null };
  if (s.logo && logoP) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)'; roundRect(ctx, logoP.plate, logoP.plate.h * 0.18); ctx.fill();
    ctx.drawImage(s.logo, logoP.image.x, logoP.image.y, logoP.image.w, logoP.image.h);
    rects.logo = logoP.plate;
    report.images.push({ role: 'logo', requested: true, loaded: true, ...logoSize, upscale: Math.max(logoP.image.w / logoSize.w, logoP.image.h / logoSize.h) });
  } else if (s.requested?.logo) report.images.push({ role: 'logo', requested: true, loaded: false });

  // The words: the largest size that fits, on a plate.
  let fit = null;
  const textColor = s.textColor || '#ffffff'; const bannerColor = s.bannerColor || '#000000';
  let backdrop = null;
  if (s.text) {
    const measure = (t, size) => { ctx.font = canvasFont(font, size, 800); return ctx.measureText(t).width; };
    const padFor = (size) => ({ x: size * 0.55, y: size * 0.4 });
    const maxSize = Math.round(H * 0.085);
    const pad = padFor(maxSize);
    fit = fitText(measure, s.text, { maxWidth: T.w - pad.x * 2, maxHeight: T.h - pad.y * 2, maxLines: 2, maxSize, minSize: Math.round(H * 0.04), lineHeight: 1.2 });
    const size = fit.size; const p = padFor(size);
    ctx.font = canvasFont(font, size, 800);
    const lh = size * 1.2;
    const plate = { x: T.x - p.x, y: T.y - p.y, w: fit.width + p.x * 2, h: fit.lines.length * lh - (lh - size) + p.y * 2 };
    backdrop = averageColor(ctx, plate);
    ctx.save(); ctx.globalAlpha = 0.86; ctx.fillStyle = bannerColor; roundRect(ctx, plate, size * 0.35); ctx.fill(); ctx.restore();
    ctx.fillStyle = textColor; ctx.textBaseline = 'top';
    fit.lines.forEach((l, i) => ctx.fillText(l, T.x, T.y + i * lh));
    rects.plate = plate;
    rects.text = { x: T.x, y: T.y, w: fit.width, h: fit.lines.length * lh - (lh - size) }; // the words themselves (the safe-area and overlap checks look at these)
  }

  // Play button and time badge (the same drawing as the classic thumbnail).
  const pp = playPlacement(W, H);
  if (s.play?.show !== false && s.draw?.play) {
    s.draw.play(ctx, pp.cx, pp.cy, pp.r, s.play || {});
    rects.play = { x: pp.cx - pp.r, y: pp.cy - pp.r, w: pp.r * 2, h: pp.r * 2 };
  }
  if (s.duration?.show && s.seconds > 0 && s.draw?.duration) {
    const label = s.draw.durationLabel(s.seconds);
    ctx.font = `700 ${Math.round(H * 0.055)}px Inter, system-ui, sans-serif`;
    rects.duration = durationPlacement(W, H, ctx.measureText(label).width);
    s.draw.duration(ctx, label, W, H, s.duration);
  }

  const quality = checkThumbnailQuality({
    width: W, height: H, text: s.text, fit, textColor, bannerColor, backdrop: backdrop || undefined, bannerAlpha: 0.86,
    textRect: rects.text, logoRect: rects.logo, playRect: rects.play, durationRect: rects.duration, images: report.images,
  });
  return { layout: L.layout, fit, rects, quality };
}

export { fitRects };
