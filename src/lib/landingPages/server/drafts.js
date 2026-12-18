/**
 * Private autosave drafts and version history for landing pages (VP-035, VP-036, VP-131), kept on the server so they
 * follow the owner to another device. Same shape as pages.js: every function takes a service-role Supabase client
 * (`db`) and the Clerk user id, resolves the page through getOwnedPage (so another user's page id is a plain 404) and
 * still filters every query by clerk_user_id. A draft or a version NEVER changes the live page: the editor applies a
 * restored version and saves it the normal way.
 */
import { randomUUID } from 'node:crypto';
import { sanitizePuck } from '../templates.js';
import { MAX_DRAFT_BYTES, MAX_VERSIONS, compareRevisions, isNewVersion, makeVersion } from '../enhance/drafts.js';
import { HttpError, getOwnedPage } from './pages.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clip = (v, n) => String(v ?? '').slice(0, n);
const bad = (code, message) => new HttpError(400, code, message);
const tooLarge = () => new HttpError(413, 'DRAFT_TOO_LARGE', 'This page is too large to keep a draft of');
const noVersion = () => new HttpError(404, 'NOT_FOUND', 'Version not found');

// PostgREST / Postgres codes for "the table is not there": the migration has not been applied yet.
const MISSING = new Set(['42P01', 'PGRST205', 'PGRST200', '42703']);
function dbFail(error, fallback) {
  if (!error) return;
  if (MISSING.has(error.code) || /does not exist|schema cache/i.test(String(error.message || ''))) {
    throw new HttpError(503, 'DRAFTS_UNAVAILABLE', 'Draft sync is not available yet');
  }
  throw new HttpError(500, 'DB_ERROR', fallback || 'Could not reach the saved drafts');
}

const draftOut = (row) => ({ puck: row.puck, title: row.title || '', baseUpdatedAt: row.base_updated_at || '', updatedAt: row.updated_at });
const versionMeta = (row) => ({ id: row.id, label: row.label || '', title: row.title || '', at: row.created_at });

/** Validate + bound the Puck data the same way the page does, and cap its size. */
function cleanPuck(input) {
  const puck = sanitizePuck(input);
  if (!puck) throw bad('BAD_DRAFT', 'That page data is not valid');
  if (JSON.stringify(puck).length > MAX_DRAFT_BYTES) throw tooLarge();
  return puck;
}

// ------------------------------------------------------------------ drafts

/** Store (replace) the owner's private draft. 409 DRAFT_CONFLICT when the live page changed since baseUpdatedAt. */
export async function saveDraft(db, userId, pageId, input = {}) {
  const page = await getOwnedPage(db, userId, pageId);
  const puck = cleanPuck(input.puck);
  if (compareRevisions({ baseUpdatedAt: input.baseUpdatedAt, serverUpdatedAt: page.updated_at }) === 'conflict') {
    throw new HttpError(409, 'DRAFT_CONFLICT', 'This page changed somewhere else since you started editing');
  }
  const base = Date.parse(input.baseUpdatedAt || '');
  const row = {
    page_id: pageId, clerk_user_id: userId, puck, title: clip(input.title, 200),
    base_updated_at: Number.isFinite(base) ? new Date(base).toISOString() : null,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await db.from('landing_page_drafts').upsert(row, { onConflict: 'page_id' }).select('puck, title, base_updated_at, updated_at').single();
  dbFail(error, 'Could not save the draft');
  return draftOut(data || row);
}

/** The owner's draft, or null. `stale` says the live page is newer than the draft's starting point. */
export async function getDraft(db, userId, pageId) {
  const page = await getOwnedPage(db, userId, pageId);
  const { data, error } = await db.from('landing_page_drafts').select('puck, title, base_updated_at, updated_at').eq('page_id', pageId).eq('clerk_user_id', userId).maybeSingle();
  dbFail(error, 'Could not load the draft');
  if (!data) return null;
  return { ...draftOut(data), stale: compareRevisions({ baseUpdatedAt: data.base_updated_at, serverUpdatedAt: page.updated_at }) === 'conflict' };
}

export async function discardDraft(db, userId, pageId) {
  await getOwnedPage(db, userId, pageId);
  const { error } = await db.from('landing_page_drafts').delete().eq('page_id', pageId).eq('clerk_user_id', userId);
  dbFail(error, 'Could not discard the draft');
}

/** The draft's content, sanitized, ready for the editor to load and save. Does not write the page. */
export async function applyDraft(db, userId, pageId) {
  const draft = await getDraft(db, userId, pageId);
  if (!draft) throw new HttpError(404, 'NO_DRAFT', 'There is no draft for this page');
  return { puck: cleanPuck(draft.puck), title: draft.title };
}

// ------------------------------------------------------------------ versions

async function newestVersions(db, userId, pageId, columns) {
  const { data, error } = await db.from('landing_page_versions').select(columns).eq('page_id', pageId).eq('clerk_user_id', userId).order('created_at', { ascending: false }).limit(MAX_VERSIONS + 5);
  dbFail(error, 'Could not load the versions');
  return data || [];
}

/** Add a version unless it is identical to the newest one; keep the newest MAX_VERSIONS. */
export async function addVersion(db, userId, pageId, input = {}) {
  await getOwnedPage(db, userId, pageId);
  const puck = cleanPuck(input.puck);
  const made = makeVersion({ puck, title: input.title, label: input.label });
  if (!made) throw tooLarge();
  const existing = await newestVersions(db, userId, pageId, 'id, label, title, puck, created_at');
  const sorted = [...existing].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  if (!isNewVersion(sorted, puck)) return { version: versionMeta(sorted[0]), added: false };
  const row = { id: randomUUID(), page_id: pageId, clerk_user_id: userId, label: made.label, title: made.title, puck, created_at: new Date().toISOString() };
  const { data, error } = await db.from('landing_page_versions').insert(row).select('id, label, title, created_at').single();
  dbFail(error, 'Could not save the version');
  // Prune: anything beyond the newest MAX_VERSIONS (the database trigger does the same as a backstop).
  const drop = sorted.slice(MAX_VERSIONS - 1).map((v) => v.id);
  if (drop.length) {
    const { error: delErr } = await db.from('landing_page_versions').delete().eq('page_id', pageId).eq('clerk_user_id', userId).in('id', drop);
    dbFail(delErr, 'Could not trim old versions');
  }
  return { version: versionMeta(data || row), added: true };
}

/** Newest first, without the page data (fetch one with getVersion/restoreVersion). */
export async function listVersions(db, userId, pageId) {
  await getOwnedPage(db, userId, pageId);
  const rows = await newestVersions(db, userId, pageId, 'id, label, title, created_at');
  return rows.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, MAX_VERSIONS).map(versionMeta);
}

async function ownedVersion(db, userId, pageId, versionId) {
  await getOwnedPage(db, userId, pageId);
  if (typeof versionId !== 'string' || !UUID_RE.test(versionId)) throw noVersion();
  const { data, error } = await db.from('landing_page_versions').select('id, label, title, puck, created_at').eq('id', versionId).eq('page_id', pageId).eq('clerk_user_id', userId).maybeSingle();
  dbFail(error, 'Could not load the version');
  if (!data) throw noVersion();
  return data;
}

export async function getVersion(db, userId, pageId, versionId) {
  const row = await ownedVersion(db, userId, pageId, versionId);
  return { ...versionMeta(row), puck: row.puck };
}

/** The version's content, sanitized. It does NOT write the page: the editor applies it and saves as usual. */
export async function restoreVersion(db, userId, pageId, versionId) {
  const row = await ownedVersion(db, userId, pageId, versionId);
  return { puck: cleanPuck(row.puck), title: row.title || '' };
}

export async function deleteVersion(db, userId, pageId, versionId) {
  await ownedVersion(db, userId, pageId, versionId);
  const { error } = await db.from('landing_page_versions').delete().eq('id', versionId).eq('page_id', pageId).eq('clerk_user_id', userId);
  dbFail(error, 'Could not delete the version');
}
