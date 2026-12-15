// Hand-offs from the Storyboard studio to the host's other studios ("Animate" on a frame, "Use in a Cinema template").
// Frames drawn by OpenAI are inline (data:) images; the other studios need a web URL, so they are uploaded first.
// Kept free of the studio's own imports so it can be tested with fake uploaders.

export const UPLOAD_TIMEOUT_MS = 45000;

/** A data: URL as a File, without fetch (no network, works wherever File does). */
export function dataUrlToFile(url, name = 'storyboard-frame.png') {
  const m = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(url);
  if (!m) throw new Error('not a data URL');
  const type = m[1] || 'image/png';
  const raw = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return new File([bytes], name, { type });
}

// Rejects (and aborts the request) when `start` has not settled in `ms`, so one hung upload cannot stall a hand-off.
function withTimeout(start, ms) {
  return new Promise((resolve, reject) => {
    const ctl = new AbortController();
    const timer = setTimeout(() => { ctl.abort(); reject(new Error('upload timed out')); }, ms);
    Promise.resolve().then(() => start(ctl.signal)).then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); },
    );
  });
}

/**
 * A web URL for one frame image: a data: URL is uploaded (MuAPI when the user has a MuAPI key, otherwise the app's own
 * storage, so an OpenAI-only user keeps their images); anything else is returned as is. null when the upload fails.
 */
export async function durableImage(url, deps) {
  if (typeof url !== 'string' || !url.startsWith('data:')) return url || null;
  try {
    const file = dataUrlToFile(url);
    const viaMuapi = deps.hasMuapiKey();
    const out = await withTimeout(
      (signal) => (viaMuapi ? deps.uploadViaMuapi(file, { signal }) : deps.uploadToStorage(file)),
      deps.timeoutMs ?? UPLOAD_TIMEOUT_MS,
    );
    return typeof out === 'string' && out ? out : null;
  } catch {
    return null;
  }
}

/** The hand-off itself. One at a time: a second click while frames are uploading is ignored, not run in parallel. */
export function createHandOff(deps) {
  let busy = false;
  return async function handOff(send, target, data) {
    if (busy) { deps.toast('Still sending your frames to the other studio…', 'info'); return; }
    busy = true;
    try {
      const inline = data.kind === 'frame' ? [data.imageUrl] : (data.plan.frames || []).map((f) => f.imageUrl);
      if (inline.some((u) => typeof u === 'string' && u.startsWith('data:'))) deps.toast('Uploading your frames…', 'info');
      let lost = 0;
      if (data.kind === 'frame') {
        data.imageUrl = await durableImage(data.imageUrl, deps);
        if (!data.imageUrl) lost += 1;
      } else {
        for (const f of data.plan.frames || []) {
          const before = f.imageUrl;
          f.imageUrl = await durableImage(before, deps);
          if (before && !f.imageUrl) lost += 1;
        }
      }
      if (lost) deps.toast(`${lost} frame image${lost > 1 ? 's' : ''} could not be uploaded, so only the text was sent.`, 'warning');
      send(target, data);
    } finally {
      busy = false;
    }
  };
}
