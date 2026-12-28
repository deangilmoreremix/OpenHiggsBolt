// Turns a video frame or a picked picture into a small JPEG data URL for /api/generations/thumbnail.
const MAX_SIDE = 1280;

function toJpeg(source, width, height) {
  if (!width || !height) throw new Error('That picture could not be read.');
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.85);
}

/** The frame at `time` seconds. Uses its own CORS video, so the player on screen is left alone. */
export function frameFromVideo(url, time = 0, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const fail = () => done(reject, new Error('A frame could not be taken from this video. Upload a picture instead.'));
    const timer = setTimeout(fail, timeoutMs);
    function done(settle, value) {
      clearTimeout(timer);
      video.removeAttribute('src');
      video.load();
      settle(value);
    }
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.preload = 'auto';
    video.onerror = fail;
    const grab = () => {
      try { done(resolve, toJpeg(video, video.videoWidth, video.videoHeight)); } catch { fail(); }
    };
    const at = Math.max(time || 0, 0);
    // Seeking to where the video already is fires nothing, so the first frame is taken once it has loaded.
    if (at === 0) video.onloadeddata = grab;
    else {
      video.onloadedmetadata = () => { video.currentTime = Math.min(at, video.duration || at); };
      video.onseeked = grab;
    }
    video.src = url;
  });
}

export async function imageFromFile(file) {
  if (!file?.type?.startsWith('image/')) throw new Error('Choose a picture file.');
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('That picture could not be read.'); });
  try { return toJpeg(bitmap, bitmap.width, bitmap.height); } finally { bitmap.close?.(); }
}
