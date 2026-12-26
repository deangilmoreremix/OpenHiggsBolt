// src/lib/outreach/thumb/uploadedFont.js
//
// A brand font the person uploaded and says they may use (WOFF, WOFF2, TTF or OTF, up to 3 MB). The file is read and registered in this browser only
// (FontFace); it is never sent to a server. The campaign's thumbnail settings keep only its name (`email.thumb.brandFont = { family, name }`), because the
// campaign draft lives in localStorage and is far too small for a font. The file itself is kept in this browser's IndexedDB, so it is still here after a reload.
// On another device the file is not there: the thumbnail then falls back to the default font and says so.
//
// The validation, the registering and `document.fonts.load` live in the shared engine (personalized/brandFont.ts, one copy for the whole app), reached through
// `bridge()` (the lazily loaded template engine). Every function takes its dependencies as options so it can be tested without a browser.

export const BRAND_FAMILY = /^Brand [\w ]{1,30}$/;
const KEY = 'smartvideo-outreach-brand-font-v1:';
const ready = new Set(); // families confirmed drawable in this page

const defaultStore = () => ({
  async get(k) { const m = await import('idb-keyval'); return m.get(k); },
  async set(k, v) { const m = await import('idb-keyval'); return m.set(k, v); },
  async del(k) { const m = await import('idb-keyval'); return m.del(k); },
});

/** A saved `brandFont` setting made safe: `{ family, name }` or null. */
export function cleanBrandFont(v) {
  if (!v || typeof v !== 'object' || !BRAND_FAMILY.test(String(v.family || ''))) return null;
  return { family: String(v.family), name: String(v.name || v.family).slice(0, 60) };
}

/** The family to draw with right now (synchronous): the setting's family only when it has been confirmed drawable in this page. */
export const readyFamily = (brandFont) => { const f = cleanBrandFont(brandFont); return f && ready.has(f.family) ? f.family : ''; };

/** Test hook. */
export const _resetReady = () => ready.clear();

/**
 * Register an uploaded font and keep it on this device.
 * @returns {Promise<{ family:string, name:string, kept:boolean }>} rejects with a plain-language message when the file or the missing confirmation is the problem.
 */
export async function importBrandFont(file, { confirmed, bridge, store = defaultStore(), doc = globalThis.document } = {}) {
  const B = await bridge();
  const family = await B.loadBrandFont(file, doc, { confirmed: confirmed === true });
  ready.add(family);
  let kept = true;
  try { const data = B.brandFontData(family); if (!data) throw new Error('no data'); await store.set(KEY + family, data); } catch { kept = false; }
  return { family, name: String(file.name || family).replace(/\.(woff2?|ttf|otf)$/i, '').slice(0, 60), kept };
}

/**
 * Make a saved brand font drawable before a preview or an export draws with it: re-register it from this device's copy if needed, then wait for
 * `document.fonts.load`. Never throws. `ok` is false (with a `reason`) when there is no font to wait for, or it is missing / unreadable here.
 * @returns {Promise<{ ok:boolean, family:string, reason:string }>} `family` is '' when no font is set; callers draw in the default font whenever `ok` is false.
 */
export async function ensureBrandFont(brandFont, { bridge, store = defaultStore(), doc = globalThis.document } = {}) {
  const f = cleanBrandFont(brandFont);
  if (!f) return { ok: true, family: '', reason: '' };
  ready.delete(f.family);
  const fail = (reason) => ({ ok: false, family: f.family, reason });
  try {
    const B = await bridge();
    if (!B.brandFontReady(f.family)) {
      const data = await store.get(KEY + f.family);
      if (!data) return fail(`The font file for “${f.name}” is not on this device. Upload it again in the thumbnail designer.`);
      await B.restoreBrandFonts({ [f.family]: data }, doc);
    }
    if (!B.brandFontReady(f.family)) return fail(`The font file for “${f.name}” could not be read. Upload it again.`);
    await doc.fonts?.load?.(`800 20px "${f.family}"`);
    if (doc.fonts?.check && !doc.fonts.check(`800 20px "${f.family}"`)) return fail(`The browser could not load “${f.name}”.`);
    ready.add(f.family);
    return { ok: true, family: f.family, reason: '' };
  } catch (err) { return fail(`The font “${f.name}” could not be loaded: ${err?.message || err}`); }
}

/** Forget a font on this device. */
export async function forgetBrandFont(family, { store = defaultStore() } = {}) {
  ready.delete(family);
  try { await store.del(KEY + family); } catch { /* nothing to remove */ }
}

/** The sentence shown when a thumbnail is made without the chosen font. */
export const fallbackNotice = (reason) => `${reason} The default font (Inter) was used instead.`;
