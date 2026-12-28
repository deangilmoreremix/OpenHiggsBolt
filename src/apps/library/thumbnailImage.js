// Turns a video frame or a picked picture into a small JPEG data URL for /api/generations/thumbnail.
const MAX_SIDE = 1280;

function toJpeg(source, width, height) {
  if (!width || !height) throw new Error('That picture could not be read.');
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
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
    // A hair past the start, so the first frame is painted rather than black.
    video.onloadedmetadata = () => { video.currentTime = Math.min(Math.max(time, 0.1), video.duration || 0.1); };
    video.onseeked = () => {
      try { done(resolve, toJpeg(video, video.videoWidth, video.videoHeight)); } catch { fail(); }
    };
    video.src = url;
  });
}

export async function imageFromFile(file) {
  if (!file?.type?.startsWith('image/')) throw new Error('Choose a picture file.');
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('That picture could not be read.'); });
  try { return toJpeg(bitmap, bitmap.width, bitmap.height); } finally { bitmap.close?.(); }
}
