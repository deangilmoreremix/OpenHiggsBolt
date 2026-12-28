// Account copy of what the studios generate ("Library"). The studios keep their browser history in localStorage for their
// sidebars; this module also sends each finished result to the signed-in account (POST /api/generations ->
// public.smartvideo_generations), so it follows the account to any browser and shows in the Library.
//
//  - A result whose upload fails waits in a small per-account queue and is sent on the next call.
//  - Browser history made before this existed (or signed out) is uploaded once per account (claimLocalHistory).

import { initIdentity, getUserId } from './identity.js';

const LOCAL_KEYS = [
  ['muapi_history', 'image', 'image'],
  ['video_history', 'video', 'video'],
  ['cinema_history', 'cinema', 'image'],
  ['lipsync_history', 'lipsync', 'video'],
];
const CLAIM_PREFIX = 'sv_go_history_claimed:';
const UNSENT_PREFIX = 'sv_go_history_unsent:';
const MAX_UNSENT = 200;
const BATCH = 100;

/** Fired on `window` after the account Library changes, so open views (the header Personalize / Video page buttons) reload. */
export const ACCOUNT_LIBRARY_CHANGED = 'account-library-changed';
const announceLibraryChanged = () => {
  try { if (typeof window !== 'undefined') window.dispatchEvent(new Event(ACCOUNT_LIBRARY_CHANGED)); } catch { /* no window */ }
};

const read = (key) => {
  try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
};
const write = (key, list) => {
  try { if (list.length) localStorage.setItem(key, JSON.stringify(list)); else localStorage.removeItem(key); } catch { /* storage full or blocked */ }
};

async function signedInUser() {
  try { await initIdentity(); } catch { /* signed out */ }
  return getUserId();
}

async function postItems(items) {
  const res = await fetch('/api/generations', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  });
  if (!res.ok) throw new Error(`save failed (${res.status})`);
}

/** The entry the studio saved -> the shape the account stores. */
function toItem(studio, type, entry) {
  return {
    id: entry.id,
    url: entry.url,
    thumbnail_url: entry.thumbnail_url,
    prompt: entry.prompt || entry.settings?.prompt || '',
    model: entry.model || '',
    studio,
    type,
    timestamp: typeof entry.timestamp === 'number' ? new Date(entry.timestamp).toISOString() : entry.timestamp,
    parameters: Object.fromEntries(
      ['aspect_ratio', 'aspectRatio', 'duration', 'resolution', 'seed', 'mode', 'tool'].filter((k) => entry[k] != null).map((k) => [k, entry[k]])
    ),
  };
}

/** Sends the retry queue, then any browser history that was never uploaded. Never throws. */
async function flush(userId) {
  const queueKey = UNSENT_PREFIX + userId;
  const queued = read(queueKey);
  if (queued.length) {
    try {
      for (let i = 0; i < queued.length; i += BATCH) await postItems(queued.slice(i, i + BATCH));
      write(queueKey, []);
    } catch { /* kept for the next call */ }
  }
  // Every caller reaches here after its own write succeeded and the retry queue was tried, so views can reload now.
  announceLibraryChanged();
}

/**
 * Save one finished result to the account. Fire and forget: the studio already has it in its own history.
 * @param {'image'|'video'|'cinema'|'lipsync'} studio
 * @param {'image'|'video'|'audio'} type
 * @param {object} entry what the studio's addToHistory received (needs a https url)
 */
export async function saveGenerationToAccount(studio, type, entry) {
  try {
    if (!entry?.url || !/^https:\/\//i.test(entry.url)) return;
    const userId = await signedInUser();
    if (!userId) return;
    const item = toItem(studio, type, entry);
    try {
      await postItems([item]);
    } catch {
      const queueKey = UNSENT_PREFIX + userId;
      write(queueKey, [item, ...read(queueKey).filter((q) => q.url !== item.url)].slice(0, MAX_UNSENT));
      return;
    }
    await flush(userId);
  } catch { /* the Library is a copy; never break a studio over it */ }
}

// ── Completed results reported by the studios ──────────────────────────────
// Every studio in the shell calls onGenerationComplete(data) with a slightly different shape ({ url, model, prompt,
// type }, Layers' result with an images/outputs array, Edit's { url, tool, model }, ...). This turns any of them into
// account items, so one hook in the shell covers all of them.
const DEFAULT_TYPE = { image: 'image', cinema: 'image', 'ai-influencer': 'image', layers: 'image', audio: 'audio' };
const EXT = { video: /\.(mp4|webm|mov|m4v)(\?|#|$)/i, image: /\.(png|jpe?g|webp|gif|avif)(\?|#|$)/i, audio: /\.(mp3|wav|m4a|ogg|aac|flac)(\?|#|$)/i };

const urlOf = (v) => (typeof v === 'string' ? v : v && typeof v === 'object' ? (v.url || v.image_url || v.video_url || v.audio_url || null) : null);

function resultUrls(data) {
  if (!data || typeof data !== 'object') return [];
  const lists = [data.images, data.outputs, data.output?.images, data.urls, data.layers].filter(Array.isArray);
  const urls = [urlOf(data), ...lists.flat().map(urlOf)];
  return [...new Set(urls.filter((u) => typeof u === 'string' && /^https:\/\//i.test(u)))];
}

function typeFor(tabId, data, url) {
  if (data.type === 'image' || data.type === 'video' || data.type === 'audio') return data.type;
  for (const t of ['video', 'image', 'audio']) if (EXT[t].test(url)) return t;
  return DEFAULT_TYPE[tabId] || 'video';
}

/** Account items for one onGenerationComplete payload (empty when it carries no https result). Exported for tests. */
export function itemsFromCompletion(tabId, data) {
  return resultUrls(data).map((url) => toItem(tabId, typeFor(tabId, data, url), { ...data, url, id: undefined }));
}

/**
 * Called from the shell's onGenerationComplete for every studio tab. Fire and forget; never throws.
 * @param {string} tabId the studio tab (image, video, lipsync, ...)
 * @param {object} data what the studio passed to onGenerationComplete
 */
export async function saveCompletedToAccount(tabId, data) {
  try {
    const items = itemsFromCompletion(tabId, data);
    if (!items.length) return;
    const userId = await signedInUser();
    if (!userId) return;
    try {
      await postItems(items);
    } catch {
      const queueKey = UNSENT_PREFIX + userId;
      const fresh = new Set(items.map((i) => i.url));
      write(queueKey, [...items, ...read(queueKey).filter((q) => !fresh.has(q.url))].slice(0, MAX_UNSENT));
      return;
    }
    await flush(userId);
  } catch { /* the Library is a copy; never break a studio over it */ }
}

/**
 * Results kept in the browser by the studios the shell mounts (packages/studio): each saves its state under
 * hg_<studio>_studio_persistent (plus ":<hash>" when scoped to an API key) with its history in localHistory,
 * internalHistory or history. Exported for tests.
 */
export function liveStudioHistory() {
  const items = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i) || '';
      const m = /^hg_([a-z_]+)_studio_persistent(?::.*)?$/.exec(key);
      if (!m) continue;
      const tab = m[1].replaceAll('_', '-');
      let state;
      try { state = JSON.parse(localStorage.getItem(key) || 'null'); } catch { continue; }
      if (!state || typeof state !== 'object') continue;
      for (const field of ['localHistory', 'internalHistory', 'history']) {
        if (!Array.isArray(state[field])) continue;
        for (const entry of state[field]) items.push(...itemsFromCompletion(tab, entry));
      }
    }
  } catch { /* storage unavailable */ }
  return items;
}

/** Uploads this browser's existing studio history to the signed-in account, once per account. Never throws. */
export async function claimLocalHistory() {
  try {
    const userId = await signedInUser();
    if (!userId) return;
    await flush(userId);
    const claimKey = CLAIM_PREFIX + userId;
    if (localStorage.getItem(claimKey)) return;
    const items = [
      ...LOCAL_KEYS.flatMap(([key, studio, type]) =>
        read(key).filter((e) => e && /^https:\/\//i.test(e.url || '')).map((e) => toItem(studio, type, e))),
      ...liveStudioHistory(),
    ];
    for (let i = 0; i < items.length; i += BATCH) await postItems(items.slice(i, i + BATCH));
    localStorage.setItem(claimKey, String(Date.now()));
    // The imported history is in the account now: tell open views (the header buttons) to reload.
    if (items.length) announceLibraryChanged();
  } catch { /* retried on the next load */ }
}

/** The account's results, newest first. Throws when it can't be loaded. */
export async function listAccountGenerations() {
  const res = await fetch('/api/generations', { credentials: 'same-origin' });
  if (res.status === 401) return [];
  if (!res.ok) throw new Error(`load failed (${res.status})`);
  const { items } = await res.json();
  return Array.isArray(items) ? items : [];
}

/** Sets (a JPEG data URL) or removes (null) the thumbnail on a saved result. Returns the new thumbnail address. */
export async function setAccountThumbnail(url, image) {
  const res = await fetch('/api/generations/thumbnail', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, image }),
  });
  if (!res.ok) throw new Error(`thumbnail failed (${res.status})`);
  const { thumbnail_url: thumbnailUrl } = await res.json();
  announceLibraryChanged();
  return thumbnailUrl;
}

export async function deleteAccountGeneration(url) {
  const res = await fetch(`/api/generations?url=${encodeURIComponent(url)}`, { method: 'DELETE', credentials: 'same-origin' });
  if (!res.ok) throw new Error(`delete failed (${res.status})`);
  announceLibraryChanged();
}
