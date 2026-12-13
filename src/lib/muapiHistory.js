// The account's MuAPI history as Library entries.
// GO AI Studio lists everything made with the user's key (GET /api/v1/history), including work made outside GO.
// The Library lists those too, so it is not limited to what GO saved after the account save was switched on.
import { MuapiClient, normalizeStatus } from '../apps/go-ai-studio/svStudio/muapiClient';

const VIDEO = /\.(mp4|webm|mov|m4v)$/i;
const AUDIO = /\.(mp3|wav|m4a|ogg|aac|flac)$/i;

function typeOfUrl(url) {
  let path = url;
  try { path = new URL(url).pathname; } catch { /* keep the raw text */ }
  if (VIDEO.test(path)) return 'video';
  if (AUDIO.test(path)) return 'audio';
  return 'image';
}

/** One MuAPI history row as a Library entry, or null when it has nothing to show (failed, still running, no https output). */
export function historyItemToEntry(item) {
  if (!item || normalizeStatus(item.status) !== 'completed') return null;
  const outputs = Array.isArray(item.output?.outputs) ? item.output.outputs : [];
  const url = outputs.find((u) => typeof u === 'string' && /^https:\/\//i.test(u));
  if (!url) return null;
  const prompt = item.output?.inputs?.prompt;
  return {
    id: `older:${item.request_id}`,
    source: 'older',
    url,
    type: typeOfUrl(url),
    prompt: typeof prompt === 'string' ? prompt : '',
    model: item.model || '',
    studio: 'library',
    created_at: item.created_at,
  };
}

/** One page of the account's MuAPI history: { entries, next } (next is a cursor, or null at the end). */
export async function listMuapiHistory(apiKey, cursor) {
  const client = new MuapiClient({ apiKey });
  const page = await client.history(cursor);
  const entries = (Array.isArray(page?.items) ? page.items : []).map(historyItemToEntry).filter(Boolean);
  return { entries, next: page?.next_cursor || null };
}

/** Saved results first-class; MuAPI entries that are already saved (same link, or the link a saved copy came from) are dropped. */
export function mergeLibrary(saved, muapi) {
  const known = new Set();
  for (const s of saved) {
    known.add(s.url);
    const source = s.parameters?.source_url;
    if (typeof source === 'string') known.add(source);
  }
  const extra = muapi.filter((m, i) => !known.has(m.url) && muapi.findIndex((x) => x.url === m.url) === i);
  const time = (x) => Date.parse(x.created_at || x.timestamp || '') || 0;
  return [...saved, ...extra].sort((a, b) => time(b) - time(a));
}
