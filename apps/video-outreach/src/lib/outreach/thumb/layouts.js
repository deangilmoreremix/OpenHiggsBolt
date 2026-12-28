// src/lib/outreach/thumb/layouts.js
//
// Thumbnail layouts: where the presenter, the website screenshot, a product or service picture, the words and the logo go.
// Pure box maths in pixels for a thumbnail of `width`×`height`, so every layout can be unit tested and drawn the same way on a
// canvas, an OffscreenCanvas in a worker, or a preview.
//
//   presenter      your video frame fills the picture
//   bubble-site    their website fills the picture, you in a round bubble bottom-left (the existing look)
//   pip-site       their website fills the picture, you in a rounded window bottom-right (presenter over website)
//   split-product  you on one side, their product picture on the other
//   split-service  you on one side, their service picture on the other (mirrored)
//   image-bubble   a product or service picture fills the picture, you in a round bubble

export const LAYOUTS = Object.freeze({
  'presenter': { label: 'You, full picture', needs: [] },
  'bubble-site': { label: 'Their website, you in a bubble', needs: ['site'] },
  'pip-site': { label: 'You over their website', needs: ['site'] },
  'split-product': { label: 'You and their product', needs: ['product'] },
  'split-service': { label: 'You and their service', needs: ['service'] },
  'image-bubble': { label: 'Their picture, you in a bubble', needs: ['product|service'] },
});
export const LAYOUT_IDS = Object.freeze(Object.keys(LAYOUTS));

const box = (x, y, w, h) => ({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });

/** What a layout needs that a prospect does not have ('' = nothing missing). `have` = { site, product, service }. */
export function missingFor(layout, have = {}) {
  const need = LAYOUTS[layout]?.needs || [];
  for (const n of need) if (!n.split('|').some((k) => have[k])) return n.split('|')[0];
  return '';
}

/** The first of these layouts the prospect has pictures for (always ends in 'presenter'). */
export function usableLayout(wanted, have = {}) {
  const list = [].concat(wanted || [], 'presenter');
  return list.find((l) => LAYOUTS[l] && !missingFor(l, have)) || 'presenter';
}

/** The logo plate's size and place (top-right), mirrors the classic thumbnail. `logo` = {w,h} of the picture. */
export function logoPlacement(logo, width, height) {
  if (!logo?.w || !logo?.h) return null;
  const boxH = Math.round(height * 0.16);
  const pad = Math.round(boxH * 0.14);
  const s = Math.min((boxH - pad * 2) / logo.h, (width * 0.24 - pad * 2) / logo.w);
  const w = logo.w * s; const h = logo.h * s;
  const boxW = w + pad * 2;
  const x = width - boxW - width * 0.04; const y = height * 0.06;
  return { plate: box(x, y, boxW, boxH), image: { x: x + pad, y: y + (boxH - h) / 2, w, h }, takes: boxW + width * 0.03 };
}

/** Where the play button sits (centre) and its radius. */
export const playPlacement = (width, height) => ({ cx: width / 2, cy: height / 2, r: Math.round(height * 0.11) });

/**
 * Boxes for one layout.
 * @returns {{ layout:string, background:object|null, image:object|null, presenter:object, presenterShape:'full'|'circle'|'rounded', text:object, logoTakes?:number }}
 *   `background` = the website or picture area; `image` = a product/service picture area; `presenter` = where the video frame goes;
 *   `text` = the largest area the words may use (before the logo is taken off the width).
 */
export function computeLayout(layout, width, height, { logoTakes = 0 } = {}) {
  const W = width; const H = height;
  const textFull = box(W * 0.06, H * 0.07, W * 0.84 - logoTakes, H * 0.3);
  const full = box(0, 0, W, H);
  switch (layout) {
    case 'bubble-site': {
      const d = Math.round(H * 0.46);
      return { layout, background: full, image: null, presenter: box(W * 0.03, H - H * 0.05 - d, d, d), presenterShape: 'circle', text: textFull };
    }
    case 'pip-site': {
      const w = Math.round(W * 0.3); const h = Math.round(w * 9 / 16 * 1.15);
      return { layout, background: full, image: null, presenter: box(W - w - W * 0.03, H - h - H * 0.05, w, h), presenterShape: 'rounded', text: textFull };
    }
    case 'split-product': {
      // Presenter left (46%), product picture right (54%): the words sit on the presenter side.
      const split = Math.round(W * 0.46);
      return { layout, background: null, image: box(split, 0, W - split, H), presenter: box(0, 0, split, H), presenterShape: 'full', text: box(W * 0.05, H * 0.07, split - W * 0.07, H * 0.34) };
    }
    case 'split-service': {
      const split = Math.round(W * 0.54);
      return { layout, background: null, image: box(0, 0, split, H), presenter: box(split, 0, W - split, H), presenterShape: 'full', text: box(split + W * 0.02, H * 0.07, W - split - W * 0.07 - logoTakes, H * 0.34) };
    }
    case 'image-bubble': {
      const d = Math.round(H * 0.4);
      return { layout, background: null, image: full, presenter: box(W * 0.03, H - H * 0.05 - d, d, d), presenterShape: 'circle', text: textFull };
    }
    default:
      return { layout: 'presenter', background: null, image: null, presenter: full, presenterShape: 'full', text: textFull };
  }
}

/** The time badge's box (bottom-right) for a label measured `labelWidth` wide at the standard size. */
export function durationPlacement(width, height, labelWidth) {
  const size = Math.round(height * 0.055);
  const w = labelWidth + size * 0.9; const h = size * 1.6;
  return box(width - w - width * 0.03, height - h - height * 0.04, w, h);
}
