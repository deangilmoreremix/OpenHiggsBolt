// src/lib/recorder/faceFrame.js
//
// Face framing for the recorder: keep the presenter's head centred and at a pleasant size by cropping (zooming) the camera picture.
// Free and on-device. No second model is needed: the Selfie Segmenter that already runs for background blur gives a per-pixel person mask,
// and the head is read from the top of that mask. If the mask is unavailable the picture is simply left uncropped.
// Everything here is pure maths (no canvas, no camera) so it can be unit tested.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const FRAME_DEFAULTS = Object.freeze({
  // How much of the crop's height the head should fill (0.3 = a normal "head and shoulders" shot).
  faceFraction: 0.3,
  // Never zoom in further than this (a hard zoom on a 720p camera looks soft).
  maxZoom: 2,
  // The head's centre sits this far down the crop (0.4 leaves a little headroom).
  headY: 0.4,
  // How fast the crop follows (0..1 per update) and how much movement is ignored (share of the crop).
  smoothing: 0.18,
  deadZone: 0.04,
  // After this many updates with nobody found, ease back to the full picture.
  lostAfter: 45,
});

/**
 * Find the head in a person mask. `confidence` is the segmenter's 0..1 value per pixel (row-major, width*height).
 * Returns { cx, cy, size } as fractions of the picture (size = head width), or null when nobody (or too little of a person) is found.
 */
export function faceBoxFromMask(confidence, width, height, { threshold = 0.5, step = 2 } = {}) {
  if (!confidence || !width || !height || confidence.length < width * height) return null;
  const minRun = Math.max(2, Math.round(width * 0.03));
  const rows = []; // per sampled row: [left, right] of the person's pixels or null
  for (let y = 0; y < height; y += step) {
    let left = -1; let right = -1; let n = 0;
    const base = y * width;
    for (let x = 0; x < width; x += step) {
      if (confidence[base + x] >= threshold) { if (left < 0) left = x; right = x; n += 1; }
    }
    rows.push(n * step >= minRun ? [left, right] : null);
  }
  const first = rows.findIndex(Boolean);
  if (first < 0) return null;
  let last = first;
  for (let i = rows.length - 1; i >= first; i -= 1) if (rows[i]) { last = i; break; }
  const personH = (last - first + 1) * step;
  if (personH < height * 0.12) return null; // a speck, not a person
  // The head is the top part of the person; shoulders (a sudden widening) start lower.
  const bandRows = Math.max(3, Math.round(((personH * 0.3) / step) * 0.8));
  const band = rows.slice(first, first + bandRows).filter(Boolean);
  if (band.length < 2) return null;
  const widths = band.map(([l, r]) => r - l + step).sort((a, b) => a - b);
  const headW = widths[Math.floor(widths.length / 2)];
  const centres = band.map(([l, r]) => (l + r) / 2).sort((a, b) => a - b);
  const cx = centres[Math.floor(centres.length / 2)];
  const top = first * step;
  // A head is a little taller than wide; its middle sits about 0.6 head widths below the crown.
  const cy = top + headW * 0.6;
  return { cx: clamp(cx / width, 0, 1), cy: clamp(cy / height, 0, 1), size: clamp(headW / width, 0, 1) };
}

/**
 * The crop rectangle (in source pixels) that frames the head. `face` is { cx, cy, size } as fractions; `aspect` is the output's width/height
 * (default: the source's own). With no face the full picture is returned.
 */
export function cropForFace(face, srcW, srcH, { aspect = srcW / srcH, ...opts } = {}) {
  const o = { ...FRAME_DEFAULTS, ...opts };
  const full = fitAspect(srcW, srcH, aspect);
  if (!face || !(face.size > 0)) return { ...full, x: (srcW - full.w) / 2, y: (srcH - full.h) / 2, zoom: 1 };
  const headPx = face.size * srcW;
  let h = clamp(headPx / o.faceFraction, full.h / o.maxZoom, full.h);
  let w = h * aspect;
  if (w > full.w) { w = full.w; h = w / aspect; }
  const x = clamp(face.cx * srcW - w / 2, 0, srcW - w);
  const y = clamp(face.cy * srcH - h * o.headY, 0, srcH - h);
  return { x, y, w, h, zoom: full.h / h };
}

/** The biggest rectangle of a given aspect that fits the source. */
function fitAspect(srcW, srcH, aspect) {
  return srcW / srcH > aspect ? { w: srcH * aspect, h: srcH } : { w: srcW, h: srcW / aspect };
}

/**
 * Follow a target crop smoothly. Small movements are ignored (no jitter while someone talks), bigger ones are eased.
 * `prev` and `target` are crops from cropForFace; returns the crop to draw.
 */
export function smoothCrop(prev, target, { smoothing = FRAME_DEFAULTS.smoothing, deadZone = FRAME_DEFAULTS.deadZone } = {}) {
  if (!prev) return target;
  const dx = Math.abs(target.x + target.w / 2 - (prev.x + prev.w / 2)) / prev.w;
  const dy = Math.abs(target.y + target.h / 2 - (prev.y + prev.h / 2)) / prev.h;
  const dz = Math.abs(target.h - prev.h) / prev.h;
  if (Math.max(dx, dy, dz) < deadZone) return prev;
  const k = clamp(smoothing, 0.01, 1);
  const cx = prev.x + prev.w / 2 + (target.x + target.w / 2 - (prev.x + prev.w / 2)) * k;
  const cy = prev.y + prev.h / 2 + (target.y + target.h / 2 - (prev.y + prev.h / 2)) * k;
  const h = prev.h + (target.h - prev.h) * k;
  const w = h * (target.w / target.h);
  return { x: cx - w / 2, y: cy - h / 2, w, h, zoom: target.zoom + (prev.zoom - target.zoom) * (1 - k) };
}

/** Keep a crop inside the picture. */
export function clampCrop(c, srcW, srcH) {
  const w = Math.min(c.w, srcW); const h = Math.min(c.h, srcH);
  return { ...c, w, h, x: clamp(c.x, 0, srcW - w), y: clamp(c.y, 0, srcH - h) };
}

/**
 * One step of the framing loop. `state` is { crop, lost } (start with null). `face` is the newest detection or null.
 * Returns { crop, lost, active } where `active` is false when the picture should be drawn uncropped.
 */
export function stepFraming(state, face, srcW, srcH, opts = {}) {
  const o = { ...FRAME_DEFAULTS, ...opts };
  const prev = state?.crop || null;
  if (face) {
    const target = cropForFace(face, srcW, srcH, o);
    const crop = clampCrop(smoothCrop(prev, target, o), srcW, srcH);
    return { crop, lost: 0, active: true };
  }
  const lost = (state?.lost || 0) + 1;
  if (!prev) return { crop: null, lost, active: false };
  if (lost < o.lostAfter) return { crop: prev, lost, active: true }; // hold the last framing for a moment (a turned head, a blink of the model)
  // Ease back out to the whole picture.
  const full = cropForFace(null, srcW, srcH, o);
  const crop = clampCrop(smoothCrop(prev, full, { ...o, deadZone: 0 }), srcW, srcH);
  const done = Math.abs(crop.h - full.h) / full.h < 0.01;
  return { crop: done ? null : crop, lost, active: !done };
}
