// src/lib/outreach/thumb/render.js
//
// Renders a composed thumbnail (compose.js) from a plain "job" description. The core is environment-neutral: it is given a small
// `env` (make a canvas, load a picture, load a font, turn a canvas into a Blob), so the same code runs on the page (main thread) and
// inside the bulk worker (OffscreenCanvas, bulk.worker.js). Nothing here uploads or stores anything.
import { drawComposedThumbnail } from './compose.js';
import { THUMB_W, THUMB_H, drawPlay, drawDuration, durationLabel } from '../thumbnail.js';

const DRAW = Object.freeze({ play: drawPlay, duration: drawDuration, durationLabel });

/**
 * @param {object} env  { makeCanvas(w,h), loadImage(url)->Promise<img|null>, loadFont(id)->Promise<boolean>, toBlob(canvas)->Promise<Blob> }
 * @param {object} job
 *   layout, text, fontId, textColor, bannerColor, play, duration, seconds
 *   frame                a picture of the presenter (canvas / ImageBitmap)
 *   siteUrl, imageUrl, logoUrl   pictures to load (empty = not wanted)
 *   imageRole, imageFit, imageFocal, presenterFocal
 *   width, height        default 960×540
 * @returns {Promise<{ blob:Blob, quality:object, layout:string, fontLoaded:boolean }>}
 */
export async function renderComposedStill(env, job) {
  const width = job.width || THUMB_W; const height = job.height || THUMB_H;
  const [fontLoaded, site, image, logo] = await Promise.all([
    job.fontId ? env.loadFont(job.fontId) : true,
    job.siteUrl ? env.loadImage(job.siteUrl) : null,
    job.imageUrl ? env.loadImage(job.imageUrl) : null,
    job.logoUrl ? env.loadImage(job.logoUrl) : null,
  ]);
  const canvas = env.makeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const out = drawComposedThumbnail(ctx, {
    layout: job.layout, width, height, frame: job.frame || null, site, image, logo,
    imageRole: job.imageRole, imageFit: job.imageFit, imageFocal: job.imageFocal, presenterFocal: job.presenterFocal,
    requested: { site: !!job.siteUrl, image: !!job.imageUrl, logo: !!job.logoUrl },
    text: job.text || '', textColor: job.textColor, bannerColor: job.bannerColor, fontId: job.fontId,
    play: job.play, duration: job.duration, seconds: job.seconds || 0, progress: 0, draw: DRAW,
  });
  // A brand font that did not load is not an error: the font stack falls back to Inter / system fonts. Tell the user though.
  if (!fontLoaded) out.quality.issues.push({ id: 'font-fallback', level: 'warn', message: 'The brand font could not be loaded, so a standard font was used.' });
  const blob = await env.toBlob(canvas);
  return { blob, quality: out.quality, layout: out.layout, fontLoaded: !!fontLoaded };
}

/** A picture loader that remembers what it loaded (many prospects share one website screenshot or logo). Failed loads resolve to null. */
export function cachedLoader(load, limit = 60) {
  const cache = new Map();
  return (url) => {
    if (!url) return Promise.resolve(null);
    if (cache.has(url)) return cache.get(url);
    const p = Promise.resolve().then(() => load(url)).catch(() => null);
    cache.set(url, p);
    if (cache.size > limit) cache.delete(cache.keys().next().value);
    return p;
  };
}

/** The page's own environment (needs `document`). */
export async function pageEnv() {
  const { loadImage } = await import('../thumbnail.js');
  const { loadBrandFont } = await import('./fontLoader.js');
  return {
    makeCanvas: (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }),
    loadImage: cachedLoader(loadImage),
    loadFont: (id) => loadBrandFont(id),
    toBlob: (c) => new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the thumbnail.'))), 'image/jpeg', 0.88)),
  };
}
