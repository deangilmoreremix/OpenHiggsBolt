// Bulk thumbnail rendering off the main thread (see bulk.js). Runs compose.js on an OffscreenCanvas.
import { renderComposedStill, cachedLoader } from './render.js';
import { loadBrandFont } from './fontLoader.js';

let frame = null;
const loadImage = cachedLoader(async (url) => {
  const res = await fetch(url, { mode: 'cors' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return createImageBitmap(await res.blob());
});
const env = {
  makeCanvas: (w, h) => new OffscreenCanvas(w, h),
  loadImage,
  loadFont: (id) => loadBrandFont(id, { fontSet: self.fonts, FontFaceCtor: self.FontFace }),
  toBlob: (c) => c.convertToBlob({ type: 'image/jpeg', quality: 0.88 }),
};

self.addEventListener('message', async ({ data }) => {
  const { id, task, input } = data || {};
  try {
    if (task === 'init') { frame = input.frame || null; self.postMessage({ id, type: 'result', result: true }); return; }
    const out = await renderComposedStill(env, { ...input, frame });
    self.postMessage({ id, type: 'result', result: out });
  } catch (err) {
    self.postMessage({ id, type: 'error', message: err?.message || String(err) });
  }
});
