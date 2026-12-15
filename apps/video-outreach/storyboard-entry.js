// Browser entry for the Storyboard studio (a vanilla-DOM studio, ported unchanged from remix-new-editor).
// It runs inside an iframe on /studio/storyboard so its Tailwind 4 reset cannot touch the host app.
import './src/style.css';
import './src/components/modals/modal-styles.css';
import './src/styles/outline-buttons.css';
import './src/styles/studio-tooltip.css';
import { apiKeyManager } from './src/lib/apiKeyManager.js';
import { StoryboardStudio } from './src/components/StoryboardStudio.js';
import { migrateLegacyStoryboards } from './src/lib/storyboardLegacy.js';
import { muapi } from './src/lib/muapi.js';
import { showToast } from './src/lib/loading.js';

// Page navigation goes to the host window (so "Open Video Studio" etc. switch the host's studio tab).
// The two remix hand-offs have no route here, so they go through the host's own cross-studio hand-off
// (window.parent.__ovSendToStudio, set by StoryboardFrame): "animate" opens Video Studio with the frame,
// "cinema-template" opens Cinema Studio with the storyboard's plan.
// Frames drawn by OpenAI are inline (data:) images; the other studios need a web URL, so they are uploaded first.
async function durableImage(url) {
  if (typeof url !== 'string' || !url.startsWith('data:')) return url || null;
  try {
    const blob = await (await fetch(url)).blob();
    return await muapi.uploadFile(new File([blob], 'storyboard-frame.png', { type: blob.type || 'image/png' }));
  } catch {
    return null; // the prompt still goes along; the user is told below
  }
}
async function handOff(send, target, data) {
  const inline = data.kind === 'frame' ? [data.imageUrl] : (data.plan.frames || []).map((f) => f.imageUrl);
  const needsUpload = inline.some((u) => typeof u === 'string' && u.startsWith('data:'));
  if (needsUpload) showToast('Uploading your frames…', 'info');
  let lost = 0;
  if (data.kind === 'frame') {
    data.imageUrl = await durableImage(data.imageUrl);
    if (!data.imageUrl) lost += 1;
  } else {
    for (const f of data.plan.frames || []) {
      const before = f.imageUrl;
      f.imageUrl = await durableImage(before);
      if (before && !f.imageUrl) lost += 1;
    }
  }
  if (lost) showToast(`${lost} frame image${lost > 1 ? 's' : ''} could not be uploaded, so only the text was sent.`, 'warning');
  send(target, data);
}
const HANDOFF_PAGES = ['animate', 'cinema-template'];
window.__ovNavigate = (page, params = {}) => {
  if (HANDOFF_PAGES.includes(page)) {
    // These two only ever go through the host's hand-off. If that cannot complete, say so; never fall back to a page
    // load, which would put the whole plan (prompts, image URLs) in the address bar and land on a route that is not a studio.
    try {
      const send = window.parent !== window ? window.parent.__ovSendToStudio : null;
      if (typeof send !== 'function') throw new Error('no host');
      if (page === 'animate') {
        const frame = JSON.parse(sessionStorage.getItem('storyboard_animate_frame') || 'null');
        if (!frame || !frame.imageUrl) throw new Error('no frame');
        handOff(send, 'video', { kind: 'frame', ...frame }).catch(handOffFailed);
      } else {
        handOff(send, 'cinema', { kind: 'plan', plan: JSON.parse(params.storyboard) }).catch(handOffFailed);
      }
    } catch { handOffFailed(); }
    return;
  }
  const qs = new URLSearchParams(params).toString();
  const url = `/studio/${String(page || '').replace(/^\/+|\/+$/g, '')}${qs ? `?${qs}` : ''}`;
  try { window.parent.location.assign(url); } catch { window.location.assign(url); }
};
function handOffFailed() { showToast('Could not open the other studio from here. Your storyboard is unchanged.', 'error'); }

// The host (StandaloneShell) holds the keys: the Muapi key in memory (and Settings), the OpenAI key as plain text in
// localStorage ('openai_key'), while this manager stores an obfuscated copy, so it cannot read the host's value itself.
// Hand both over without persisting them, now and whenever the host changes them (a message from StoryboardFrame, or a
// storage event: the host's Settings popup writes localStorage from the top window, which fires one in this frame).
// This studio has no key entry of its own (its prompt opens the host's popup), so the host is the single source of truth:
// a key the host no longer has is dropped here too. Only this frame's session copy and cache are cleared, never
// clearKey()/clearOpenAIKey(), which would also delete the host's own localStorage values.
function dropSessionKey(kind) {
  try {
    apiKeyManager._cache[kind] = { key: null, hash: null };
    sessionStorage.removeItem(`${kind}_key`);
    sessionStorage.removeItem(`${kind}_key_hash`);
  } catch { /* storage unavailable */ }
}
async function syncHostKeys() {
  try {
    const hostKey = window.parent !== window ? window.parent.__MUAPI_KEY__ : null;
    if (hostKey) { if (apiKeyManager.getMuapiKey() !== hostKey) await apiKeyManager.setKey(hostKey, false); }
    else if (window.parent !== window) dropSessionKey('muapi');
  } catch { /* standalone, or the studio asks for a key itself */ }
  try {
    const plain = (localStorage.getItem('openai_key') || '').trim();
    let ownFormat = false; // this manager's own obfuscated copy decodes by itself, so it needs no bridge
    try { ownFormat = atob(plain).startsWith('muapi_2024_'); } catch { /* not base64: a plain host key */ }
    if (!plain) dropSessionKey('openai');
    else if (plain.length >= 10 && !ownFormat && apiKeyManager.getOpenAIKey() !== plain) await apiKeyManager.setOpenAIKey(plain, false);
  } catch { /* no usable OpenAI key on the host */ }
}
await syncHostKeys();
window.addEventListener('message', (e) => { if (e.origin === window.location.origin && e.data && e.data.type === 'ov:keys-changed') syncHostKeys(); });
window.addEventListener('storage', (e) => { if (!e.key || e.key === 'openai_key' || e.key === 'muapi_key') syncHostKeys(); });

// Storyboards saved by the previous planner become projects in this studio (once; the old copy is kept).
migrateLegacyStoryboards(localStorage);

const page = StoryboardStudio();
document.getElementById('root').replaceChildren(page);

// The studio's cleanup flushes edits still waiting on the 1.5 s autosave. The host calls window.__ovCleanup before it
// removes this frame, and pagehide covers the frame being closed or reloaded.
let cleaned = false;
window.__ovCleanup = () => { if (cleaned) return; try { page.cleanup && page.cleanup(); cleaned = true; } catch { /* ignore */ } };
window.addEventListener('pagehide', () => window.__ovCleanup());
// The cleanup above removed the studio's listeners and timers. A page restored from the back-forward cache would show
// a studio that no longer saves, so start it again from the saved copy.
window.addEventListener('pageshow', (e) => { if (e.persisted && cleaned) window.location.reload(); });
