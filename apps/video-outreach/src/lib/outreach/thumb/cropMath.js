// src/lib/outreach/thumb/cropMath.js
//
// Picture fitting for thumbnails: how a product, service or website picture fills a box. Pure maths.
//   cover   fills the box and crops the overflow (around a focal point you can choose)
//   contain shows the whole picture inside the box (bars where it does not fit)

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** A focal point as fractions of the picture ({x:0..1, y:0..1}); the centre when missing or wrong. */
export function focalPoint(f) {
  const n = (v) => (Number.isFinite(Number(v)) ? clamp(Number(v), 0, 1) : 0.5);
  return { x: n(f?.x), y: n(f?.y) };
}

/** The pixel size of a picture element, image bitmap, canvas or video. */
export function sizeOf(img) {
  const w = img?.videoWidth || img?.naturalWidth || img?.width || 0;
  const h = img?.videoHeight || img?.naturalHeight || img?.height || 0;
  return { w, h };
}

/**
 * Where to draw a picture of `iw`×`ih` into the box `box` = {x,y,w,h}.
 * Returns { sx, sy, sw, sh, dx, dy, dw, dh }: the part of the picture to take and where it goes (drawImage's nine arguments).
 * `zoom` (>=1) crops in further with cover.
 */
export function fitRects(iw, ih, box, { fit = 'cover', focal, zoom = 1 } = {}) {
  if (!iw || !ih || !box || !(box.w > 0) || !(box.h > 0)) return null;
  if (fit === 'contain') {
    const k = Math.min(box.w / iw, box.h / ih);
    const dw = iw * k; const dh = ih * k;
    return { sx: 0, sy: 0, sw: iw, sh: ih, dx: box.x + (box.w - dw) / 2, dy: box.y + (box.h - dh) / 2, dw, dh };
  }
  const f = focalPoint(focal);
  const z = Math.max(1, Number(zoom) || 1);
  // The part of the picture that has the box's shape.
  const k = Math.max(box.w / iw, box.h / ih) * z;
  const sw = box.w / k; const sh = box.h / k;
  const sx = clamp(f.x * iw - sw / 2, 0, iw - sw);
  const sy = clamp(f.y * ih - sh / 2, 0, ih - sh);
  return { sx, sy, sw, sh, dx: box.x, dy: box.y, dw: box.w, dh: box.h };
}

/** Draw a picture into a box with fitRects. Returns the rects used (or null if the picture has no size). */
export function drawFitted(ctx, img, box, opts = {}) {
  const { w, h } = sizeOf(img);
  const r = fitRects(w, h, box, opts);
  if (!r) return null;
  ctx.drawImage(img, r.sx, r.sy, r.sw, r.sh, r.dx, r.dy, r.dw, r.dh);
  return r;
}

/**
 * How much the picture is enlarged to fill its box (1 = exactly its own pixels, 2 = every pixel doubled).
 * Above ~1.6 a picture starts to look soft; the quality check uses this.
 */
export function upscaleFactor(iw, ih, box, opts = {}) {
  const r = fitRects(iw, ih, box, opts);
  if (!r) return Infinity;
  return Math.max(r.dw / r.sw, r.dh / r.sh);
}
