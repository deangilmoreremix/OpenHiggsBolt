/**
 * 2x sharper copy of an image, tiled so large pictures keep memory bounded. Extracted unchanged from the editor's
 * localAI.js (upscaleImage); it needs only the frame grabber and the ML worker client, so the rest of that file
 * (clip masks, depth, video matting) is not carried over.
 */
import { runLocalTask } from './mlClient.js';
import { grabFrame, canvasImageData, canvasToBlob } from './frameGrab.js';

const makeCanvas = (w, h) => {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

/** Copy ImageData pixels into a transferable payload. */
function imagePayload(imageData) {
  const data = new Uint8ClampedArray(imageData.data);
  return [{ width: imageData.width, height: imageData.height, data }, [data.buffer]];
}

/** 2x upscaled PNG of an image. Large images are tiled to keep memory bounded. */
export async function upscaleImage(src, { maxInput = 1024, tile = 256, onProgress, signal } = {}) {
  const canvas = await grabFrame(src, 0, { maxSize: maxInput, image: true, signal });
  const w = canvas.width;
  const h = canvas.height;
  const out = makeCanvas(w * 2, h * 2);
  const octx = out.getContext('2d');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const tilesX = Math.ceil(w / tile);
  const tilesY = Math.ceil(h / tile);
  let done = 0;
  for (let ty = 0; ty < tilesY; ty += 1) {
    for (let tx = 0; tx < tilesX; tx += 1) {
      const x = tx * tile;
      const y = ty * tile;
      const tw = Math.min(tile, w - x);
      const th = Math.min(tile, h - y);
      const [image, transfer] = imagePayload(ctx.getImageData(x, y, tw, th));
      const up = await runLocalTask('upscale', { image }, { transfer, signal });
      const id = new ImageData(new Uint8ClampedArray(up.data), up.width, up.height);
      const tmp = makeCanvas(up.width, up.height);
      tmp.getContext('2d').putImageData(id, 0, 0);
      octx.drawImage(tmp, 0, 0, up.width, up.height, x * 2, y * 2, tw * 2, th * 2);
      done += 1;
      onProgress?.({ stage: 'process', progress: done / (tilesX * tilesY) });
    }
  }
  return canvasToBlob(out, 'image/png');
}
