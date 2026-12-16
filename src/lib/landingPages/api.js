/**
 * Browser client for the landing page routes (app/api/landing-pages). The signed-in owner calls use the
 * Clerk session cookie; the viewer calls (events, lead form) need no sign-in.
 */
const BASE = '/api/landing-pages';

async function call(path, { method = 'GET', body, keepalive = false } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    credentials: 'same-origin',
    keepalive,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = res.status === 401 ? 'Sign in to manage landing pages' : (data?.error || `Request failed (${res.status})`);
    throw Object.assign(new Error(msg), { status: res.status, code: data?.code, ...(Array.isArray(data?.issues) ? { issues: data.issues } : {}) });
  }
  return data;
}

// owner
export const listPages = async () => (await call('')).pages;
export const createPage = async (input) => (await call('', { method: 'POST', body: input })).page;
export const getPage = async (id) => (await call(`/${encodeURIComponent(id)}`)).page;
export const updatePage = async (id, patch) => (await call(`/${encodeURIComponent(id)}`, { method: 'PATCH', body: patch })).page;
export const deletePage = (id) => call(`/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const fetchPageStats = async (id) => (await call(`/${encodeURIComponent(id)}/stats`)).stats;

// private drafts and version history (owner). They answer 404/503 until the drafts migration is applied: callers fall back to this device.
export const fetchDraft = async (pageId) => (await call(`/${encodeURIComponent(pageId)}/draft`)).draft;
export const saveDraftRemote = async (pageId, { puck, title, baseUpdatedAt }) => (await call(`/${encodeURIComponent(pageId)}/draft`, { method: 'PUT', body: { puck, title, baseUpdatedAt } })).draft;
export const discardDraftRemote = (pageId) => call(`/${encodeURIComponent(pageId)}/draft`, { method: 'DELETE' });
export const listVersionsRemote = async (pageId) => (await call(`/${encodeURIComponent(pageId)}/versions`)).versions;
export const addVersionRemote = (pageId, { puck, title, label }) => call(`/${encodeURIComponent(pageId)}/versions`, { method: 'POST', body: { puck, title, label } });
export const getVersionRemote = async (pageId, versionId) => (await call(`/${encodeURIComponent(pageId)}/versions/${encodeURIComponent(versionId)}`)).version;
export const deleteVersionRemote = (pageId, versionId) => call(`/${encodeURIComponent(pageId)}/versions/${encodeURIComponent(versionId)}`, { method: 'DELETE' });

// video replies (owner): recordings visitors sent through a Video response request. 503 until the migration is applied.
export const listVideoReplies = async (pageId) => (await call(`/${encodeURIComponent(pageId)}/video-replies`)).replies;
export const setVideoReplyStatus = (pageId, id, status) => call(`/${encodeURIComponent(pageId)}/video-replies`, { method: 'PATCH', body: { id, status } });
/** A link that works for 2 minutes, made only when the owner presses play or download. */
export const signVideoReply = async (pageId, id) => (await call(`/${encodeURIComponent(pageId)}/video-replies`, { method: 'POST', body: { action: 'sign', id } })).url;
/** Deletes the video file and then the row. */
export const deleteVideoReply = (pageId, id) => call(`/${encodeURIComponent(pageId)}/video-replies?replyId=${encodeURIComponent(id)}`, { method: 'DELETE' });

// viewers
/** @param {string} pageId @param {{ kind: string, contactId?: string | null }} event */
export async function recordPageEvent(pageId, { kind, contactId = null }) {
  try {
    await call(`/${encodeURIComponent(pageId)}/events`, { method: 'POST', body: { kind, contactId }, keepalive: true });
  } catch {
    // tracking never breaks the page
  }
}
/** @param {{ pageId: string, contactId?: string | null, data: Record<string, string> }} lead */
/** @param {{ pageId: string, contactId?: string | null, data: Record<string, string>, kind?: string, submissionId?: string, attribution?: Record<string, string> | null, session?: string }} lead */
export const submitPageLead = ({ pageId, contactId = null, data, kind = 'lead-form', submissionId = '', attribution = null, session = '' }) => call(`/${encodeURIComponent(pageId)}/lead`, { method: 'POST', body: { contactId, data, kind, ...(submissionId ? { submissionId } : {}), ...(attribution && Object.keys(attribution).length ? { attribution } : {}), ...(session ? { session } : {}) } });

// contacts (owner)
export const listContacts = async (pageId) => (await call(`/${encodeURIComponent(pageId)}/contacts`)).contacts;
export const addContacts = async (pageId, contacts) => (await call(`/${encodeURIComponent(pageId)}/contacts`, { method: 'POST', body: { contacts } })).contacts;
export const removeContact = (pageId, contactId) => call(`/${encodeURIComponent(pageId)}/contacts?contactId=${encodeURIComponent(contactId)}`, { method: 'DELETE' });
/** Approve one contact's personal page (variant). The server reads the profile revision itself. */
export const setContactVariant = async (pageId, contactId, variant) => (await call(`/${encodeURIComponent(pageId)}/contacts/${encodeURIComponent(contactId)}/variant`, { method: 'PUT', body: { variant } })).contact;
export const clearContactVariant = async (pageId, contactId) => (await call(`/${encodeURIComponent(pageId)}/contacts/${encodeURIComponent(contactId)}/variant`, { method: 'DELETE' })).contact;
export const fetchContactStats = async (pageId) => (await call(`/${encodeURIComponent(pageId)}/contacts/stats`)).stats;

// MailerLite sync (owner; the key lives on the server)
const SYNC = '/api/landing-pages/sync';
async function sync(method, body) {
  const res = await fetch(SYNC, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data?.error || `Request failed (${res.status})`), { status: res.status, code: data?.code });
  return data;
}
export const syncStatus = () => sync('GET');
export const syncConnect = (apiKey) => sync('PUT', { apiKey });
export const syncDisconnect = () => sync('DELETE');
export const syncGroups = async () => (await sync('POST', { action: 'groups' })).groups;
export const syncPush = (pageId, groupId, offset = 0) => sync('POST', { action: 'push', pageId, groupId: groupId || null, offset });

// leads, delivery settings and heat maps
export const listPageLeads = async (id) => (await call(`/${encodeURIComponent(id)}/leads`)).leads;
export const getFormSettings = async (id) => (await call(`/${encodeURIComponent(id)}/form-settings`)).settings;
export const saveFormSettings = async (id, settings) => (await call(`/${encodeURIComponent(id)}/form-settings`, { method: 'PUT', body: { settings } })).settings;
export const testFormWebhooks = async (id) => (await call(`/${encodeURIComponent(id)}/form-settings/test`, { method: 'POST', body: {} })).results;
export const fetchPageHeat = async (id, { days = 30, viewport = 'all' } = {}) => (await call(`/${encodeURIComponent(id)}/heat?days=${days}&viewport=${encodeURIComponent(viewport)}`)).heat;

/**
 * Best-effort heat samples from the public page; a failed send is dropped.
 * @param {string} pageId @param {{ session: string, events: any[], contactId?: string | null }} sample
 */
export async function recordPageHeat(pageId, { session, events, contactId = null }) {
  try {
    await call(`/${encodeURIComponent(pageId)}/heat`, { method: 'POST', body: { session, events, contactId }, keepalive: true });
  } catch {
    // tracking never breaks the page
  }
}

/**
 * Anonymous detail events from the public page (batched by the tracker). sendBeacon on unload, keepalive fetch otherwise; a failed
 * send is dropped and never reaches the page.
 * @param {string} pageId @param {{ session: string, events: any[], contactId?: string | null }} batch @param {{ beacon?: boolean }} [opts]
 */
export function recordPageInteractions(pageId, { session, events, contactId = null }, { beacon = false } = {}) {
  try {
    const url = `${BASE}/${encodeURIComponent(pageId)}/events`;
    const body = JSON.stringify({ session, events, contactId });
    if (beacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function' && navigator.sendBeacon(url, new Blob([body], { type: 'application/json' }))) return;
    void fetch(url, { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' }, body }).catch(() => {});
  } catch {
    // tracking never breaks the page
  }
}

/** Viewer: the words of one arm of a running A/B test, or null (original page, unknown arm, not running, any failure). */
export async function fetchExperimentArm(pageId, experimentId, armId) {
  try {
    const res = await fetch(`${BASE}/${encodeURIComponent(pageId)}/arm?exp=${encodeURIComponent(experimentId)}&arm=${encodeURIComponent(armId)}`, { credentials: 'same-origin', cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    return data && data.changes && typeof data.changes === 'object' ? data.changes : null;
  } catch {
    return null;
  }
}

/** Owner: the page's anonymous visit events for the Insights panel. Resolves to [] when none or not set up yet (the panel then shows totals only). */
export async function fetchPageInteractions(id, { days = 30 } = {}) {
  try {
    const out = await call(`/${encodeURIComponent(id)}/interactions?days=${days}`);
    return Array.isArray(out?.rows) ? out.rows : [];
  } catch {
    return [];
  }
}

/** Like fetchPageInteractions, but says whether the events table exists: { available, rows } (available:false = not set up yet, or the call failed). */
export async function fetchPageInteractionsResult(id, { days = 30 } = {}) {
  try {
    const out = await call(`/${encodeURIComponent(id)}/interactions?days=${days}`);
    return { available: out?.available !== false, rows: Array.isArray(out?.rows) ? out.rows : [] };
  } catch {
    return { available: false, rows: [] };
  }
}
