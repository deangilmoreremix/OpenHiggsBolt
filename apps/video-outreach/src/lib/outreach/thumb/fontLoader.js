// src/lib/outreach/thumb/fontLoader.js
//
// Loads the bundled open fonts for canvas drawing with the CSS Font Loading API (FontFace + document.fonts, or `self.fonts` in a worker).
// Each font's woff2 file is a separate lazily loaded asset (Vite `?url`), so nothing is downloaded until a thumbnail uses that font.
// Nothing here ever fetches a font from a third party: the files come from the studio's own bundle.
import { FONT_CATALOG } from './fonts.js';

// One entry per font: a function returning the file's URL. Written out (not computed) so the bundler can see every file.
const FILES = {
  'inter': () => import('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url'),
  'dm-sans': () => import('@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2?url'),
  'manrope': () => import('@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2?url'),
  'montserrat': () => import('@fontsource-variable/montserrat/files/montserrat-latin-wght-normal.woff2?url'),
  'outfit': () => import('@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2?url'),
  'plus-jakarta-sans': () => import('@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2?url'),
  'work-sans': () => import('@fontsource-variable/work-sans/files/work-sans-latin-wght-normal.woff2?url'),
  'figtree': () => import('@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2?url'),
  'onest': () => import('@fontsource-variable/onest/files/onest-latin-wght-normal.woff2?url'),
  'lexend': () => import('@fontsource-variable/lexend/files/lexend-latin-wght-normal.woff2?url'),
  'space-grotesk': () => import('@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2?url'),
  'nunito': () => import('@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2?url'),
  'fredoka': () => import('@fontsource-variable/fredoka/files/fredoka-latin-wght-normal.woff2?url'),
  'lora': () => import('@fontsource-variable/lora/files/lora-latin-wght-normal.woff2?url'),
  'newsreader': () => import('@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2?url'),
  'playfair-display': () => import('@fontsource-variable/playfair-display/files/playfair-display-latin-wght-normal.woff2?url'),
  'fraunces': () => import('@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2?url'),
  'caveat': () => import('@fontsource-variable/caveat/files/caveat-latin-wght-normal.woff2?url'),
  'poppins': () => import('@fontsource/poppins/files/poppins-latin-800-normal.woff2?url'),
  'anton': () => import('@fontsource/anton/files/anton-latin-400-normal.woff2?url'),
  'bebas-neue': () => import('@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff2?url'),
  'archivo-black': () => import('@fontsource/archivo-black/files/archivo-black-latin-400-normal.woff2?url'),
  'dm-serif-display': () => import('@fontsource/dm-serif-display/files/dm-serif-display-latin-400-normal.woff2?url'),
  'permanent-marker': () => import('@fontsource/permanent-marker/files/permanent-marker-latin-400-normal.woff2?url'),
};

const loaded = new Map(); // font id -> Promise<boolean>

/** The URL of a font's file (so a worker can load it itself), or '' when the font is unknown. */
export async function fontUrl(id) {
  try { return FILES[id] ? (await FILES[id]()).default : ''; } catch { return ''; }
}

/**
 * Make a bundled font usable by canvas drawing. Resolves true when it is ready, false when it could not be loaded
 * (drawing then falls back to Inter / system fonts through the font stack, so a thumbnail is never blocked).
 * `fontSet` and `FontFaceCtor` are injectable (workers pass `self.fonts`; tests pass fakes).
 */
export function loadBrandFont(id, { fontSet = globalThis.document?.fonts || globalThis.self?.fonts, FontFaceCtor = globalThis.FontFace, url = '' } = {}) {
  const entry = FONT_CATALOG.find((f) => f.id === id);
  if (!entry || !fontSet || !FontFaceCtor) return Promise.resolve(false);
  if (loaded.has(id)) return loaded.get(id);
  const p = (async () => {
    try {
      const src = url || await fontUrl(id);
      if (!src) return false;
      const face = new FontFaceCtor(entry.family, `url(${src}) format("woff2")`, { weight: entry.weight, style: 'normal', display: 'block' });
      await face.load();
      fontSet.add(face);
      return true;
    } catch { return false; }
  })();
  loaded.set(id, p);
  p.then((ok) => { if (!ok) loaded.delete(id); }); // a failed load may be retried
  return p;
}
