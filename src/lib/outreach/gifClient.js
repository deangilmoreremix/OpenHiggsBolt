// src/lib/outreach/gifClient.js
//
// Encode RGBA frames as an animated GIF off the main thread (gif.worker.js, which runs gifEncode.js), or on this thread
// where workers are not available or fail (a strict content policy, for example). Same input, same bytes either way.

let worker = null;
let seq = 0;
const pending = new Map();
let unavailable = typeof Worker !== 'function';

function start() {
  if (worker || unavailable) return worker;
  try {
    worker = new Worker(new URL('./gif.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const p = pending.get(data?.id);
      if (!p) return;
      pending.delete(data.id);
      if (data.type === 'result') p.resolve(data.result); else p.reject(new Error(data.message || 'The GIF could not be made.'));
    };
    worker.onerror = () => {
      unavailable = true;
      for (const p of pending.values()) p.reject(Object.assign(new Error('worker failed'), { workerFailed: true }));
      pending.clear();
      worker = null;
    };
  } catch { unavailable = true; worker = null; }
  return worker;
}

/** Test hook. */
export function _resetGifClient(forceInline = false) {
  worker = null; pending.clear(); unavailable = forceInline || typeof Worker !== 'function';
}

/**
 * Loops forever. If it is bigger than `maxBytes` it is made again at 8 frames a second, then with 128 colours.
 * `signal` stops it. Returns a Blob.
 */
export async function encodeGif(frames, width, height, fps = 8, { maxBytes = 2 * 1024 * 1024, signal, colors = 256 } = {}) {
  if (signal?.aborted) throw Object.assign(new Error('Stopped'), { name: 'AbortError' });
  const w = start();
  if (w) {
    try {
      const id = ++seq;
      const bytes = await new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        signal?.addEventListener('abort', () => { pending.delete(id); reject(Object.assign(new Error('Stopped'), { name: 'AbortError' })); }, { once: true });
        // Frames are copied (not transferred) so the inline fallback below still has them.
        w.postMessage({ id, input: { frames, width, height, fps, maxBytes, colors } });
      });
      return new Blob([bytes], { type: 'image/gif' });
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
      unavailable = true; worker = null;
    }
  }
  const { encodeGifBytes } = await import('./gifEncode.js');
  return new Blob([await encodeGifBytes(frames, width, height, fps, { maxBytes, colors })], { type: 'image/gif' });
}
