/**
 * Landing pages, OpenHiggsBolt side: private form delivery settings, heat samples, the leads list and webhook delivery.
 * Same tables and SQL functions as the other app (migration 20261118100000), reached with the service role after the
 * Clerk user has been checked. Delivery reuses the shared, tested webhook logic (https only, private addresses blocked,
 * signed, retried): leadDelivery/logic.ts.
 */
import dns from 'node:dns/promises';
import { getOwnedPage, validPageId, HttpError, listContacts, pageAcceptsVisitors } from './pages.js';
import { knownContactId } from './knownContact.js';
import { CONTACT_ID_RE } from '../ids.js';
import { withRepeatCounts } from './leadStore.js';
import { reviewOf } from '../videoReply.js';
import { isForwardableWebhook, isValidEmail, isPrivateAddress, savedWebhooks, deliverWebhook, deriveSigningSecret, buildLeadEmail, MAX_ATTEMPTS } from './leadDelivery/logic.ts';
// The repo's one e-mail provider (Resend, used when RESEND_API_KEY and ALERT_EMAIL_FROM are set) and its verified-owner-address lookup.
import { getEmailAdapter } from '../../../../netlify/functions/_shared/emailAdapter.js';

const bad = (code, message) => new HttpError(400, code, message);
const dbFail = (error, fallback) => { if (error) throw new HttpError(500, 'DB_ERROR', fallback || error.message); };
const LIST_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const SESSION_RE = /^[A-Za-z0-9_-]{8,40}$/;

// ------------------------------------------------------------------ delivery settings (owner only)

export const defaultFormSettings = () => ({
  webhookEnabled: false, webhook: '', webhook2: '', webhook3: '',
  emailEnabled: false, emailAddress: '', emailAddress2: '', emailAddress3: '',
  espProvider: '', espListId: '',
  emailOwner: false,
});

const url = (v) => { const s = String(v || '').trim().slice(0, 500); return isForwardableWebhook(s) ? s : ''; };
const email = (v) => { const s = String(v || '').trim().slice(0, 254); return isValidEmail(s) ? s : ''; };

export function sanitizeFormSettings(raw) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const provider = r.espProvider === 'kit' || r.espProvider === 'mailerlite' ? r.espProvider : '';
  const listId = String(r.espListId || '').trim();
  return {
    webhookEnabled: r.webhookEnabled === true, webhook: url(r.webhook), webhook2: url(r.webhook2), webhook3: url(r.webhook3),
    emailEnabled: r.emailEnabled === true, emailAddress: email(r.emailAddress), emailAddress2: email(r.emailAddress2), emailAddress3: email(r.emailAddress3),
    espProvider: provider, espListId: provider && LIST_ID_RE.test(listId) ? listId : '',
    emailOwner: r.emailOwner === true,
  };
}

export async function getFormSettings(db, userId, pageId) {
  await getOwnedPage(db, userId, pageId);
  const { data, error } = await db.from('landing_page_form_settings').select('settings').eq('page_id', pageId).eq('clerk_user_id', userId).maybeSingle();
  dbFail(error, 'Could not load the settings');
  return sanitizeFormSettings(data?.settings);
}

export async function saveFormSettings(db, userId, pageId, settings) {
  await getOwnedPage(db, userId, pageId);
  const clean = sanitizeFormSettings(settings);
  const { error } = await db.from('landing_page_form_settings').upsert({ page_id: pageId, clerk_user_id: userId, settings: clean, updated_at: new Date().toISOString() }, { onConflict: 'page_id' });
  dbFail(error, 'Could not save the settings');
  return clean;
}

// ------------------------------------------------------------------ webhook delivery

/** Refuse hosts that resolve to a private address (rebinding / split-horizon DNS). */
export async function resolvesPublic(u) {
  const host = new URL(u).hostname;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) return true; // literal already vetted by isForwardableWebhook
  try {
    const [a, aaaa] = await Promise.all([dns.resolve4(host).catch(() => []), dns.resolve6(host).catch(() => [])]);
    const all = [...a, ...aaaa];
    return all.length > 0 && all.every((ip) => !isPrivateAddress(ip));
  } catch { return false; }
}

const realDeps = () => ({
  fetchFn: (u, init) => fetch(u, init),
  sleepFn: (ms) => new Promise((r) => setTimeout(r, ms)),
  nowFn: () => Date.now(),
  resolvesPublic,
  newId: () => crypto.randomUUID(),
});

const logRows = (ownerId, pageId, deliveries) => deliveries.map((d) => ({
  clerk_user_id: ownerId, delivery_id: d.deliveryId, project_id: pageId, clip_id: 'landing-page', kind: 'lead-form',
  url_host: d.host, ok: d.ok, http_status: d.status, attempts: d.attempts, error: d.error,
}));

/**
 * Deliver one lead. The preferred path is the shared lead-capture function (service key, deliver-only): the SAME code the timeline's
 * List Builder / Lead Generator uses, so webhooks (retried, signed), notification e-mails, Kit / MailerLite and the delivery log
 * all work. Without the function's address (or when it fails) webhooks are sent directly with the same payload.
 * Separately, when the owner switched on "Email me new leads" (settings.emailOwner), one alert goes to their verified address (alertOwner).
 */
export async function deliverLead(db, { pageId, contactId, data, kind = 'lead-form' }, deps = realDeps(), master = process.env.WEBHOOK_SIGNING_SECRET || '', capture = captureEnv(), alertDeps = {}) {
  const { data: owner } = await db.from('landing_pages').select('clerk_user_id').eq('id', pageId).eq('published', true).maybeSingle();
  const ownerId = owner?.clerk_user_id;
  if (!ownerId) return [];
  const hooks = await deliverToWebhooks(db, { pageId, ownerId, contactId, data, kind }, deps, master, capture);
  // The owner's own e-mail alert is separate from the webhooks: it runs whichever path delivered them, and never throws.
  const alert = await maybeAlertOwner(db, { pageId, ownerId, data, kind }, alertDeps);
  return alert ? [...hooks, alert] : hooks;
}

async function deliverToWebhooks(db, { pageId, ownerId, contactId, data, kind }, deps, master, capture) {
  if (capture.url && capture.key) {
    try {
      const res = await (capture.fetchImpl || fetch)(`${capture.url}/functions/v1/lead-capture`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: capture.key, Authorization: `Bearer ${capture.key}` },
        body: JSON.stringify({ pageId, contactId, kind, data, skipStore: true }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body?.ok) return [{ via: 'lead-capture', ok: true }];
    } catch { /* fall back to direct webhooks below */ }
  }
  const { data: row } = await db.from('landing_page_form_settings').select('settings').eq('page_id', pageId).maybeSingle();
  const hooks = savedWebhooks(row?.settings ?? null, true);
  if (!hooks.length) return [];
  const clipId = kind === 'list-builder' || kind === 'personalizer' ? 'list-builder' : 'landing-page';
  // The same event and payload the timeline's forms send, so one receiver can serve both.
  const body = JSON.stringify({ event: 'video_opted_in', kind, projectId: pageId, clipId, pageId, contactId, data, submittedAt: new Date().toISOString() });
  const secret = master ? await deriveSigningSecret(master, ownerId) : '';
  const deliveries = await Promise.all(hooks.map((u) => deliverWebhook({ url: u, body, event: 'video_opted_in', secret, maxAttempts: MAX_ATTEMPTS }, deps)));
  const { error } = await db.from('webhook_deliveries').insert(logRows(ownerId, pageId, deliveries));
  if (error) console.warn('[landing-pages] delivery log failed:', error.code);
  return deliveries;
}

/** Where the shared lead-capture function lives (the same Supabase project), from the server's environment. */
export const captureEnv = () => ({ url: (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '').replace(/\/$/, ''), key: process.env.SUPABASE_SERVICE_ROLE_KEY || '' });

/** "Test webhook": a signed sample to the saved addresses, so the owner can see the receiver answers. */
export async function testWebhooks(db, userId, pageId, deps = realDeps(), master = process.env.WEBHOOK_SIGNING_SECRET || '') {
  const settings = await getFormSettings(db, userId, pageId);
  const hooks = savedWebhooks(settings, true);
  if (!hooks.length) throw bad('NO_WEBHOOK', 'Switch the webhook on and save a valid https address first');
  const body = JSON.stringify({ event: 'video_opted_in', kind: 'lead-form', projectId: pageId, clipId: 'landing-page', pageId, contactId: null, data: { EMAIL: 'test@example.com', NAME: 'Test lead' }, test: true, submittedAt: new Date().toISOString() });
  const secret = master ? await deriveSigningSecret(master, userId) : '';
  return Promise.all(hooks.map((u) => deliverWebhook({ url: u, body, event: 'video_opted_in', secret, maxAttempts: 1 }, deps)));
}

// ------------------------------------------------------------------ owner e-mail alert ("Email me new leads")

export const OWNER_ALERT_HOST = 'owner-email';
const OWNER_ALERT_LIMITED_HOST = 'owner-email-limited';
/** Per page, per rolling hour. Counted from the delivery log, so it holds across server instances. */
export const MAX_OWNER_ALERTS_PER_HOUR = 20;

const alertLog = async (db, ownerId, pageId, host, ok, error, id) => {
  const { error: e } = await db.from('webhook_deliveries').insert([{
    clerk_user_id: ownerId, delivery_id: id, project_id: pageId, clip_id: 'landing-page', kind: 'lead-form',
    url_host: host, ok, http_status: null, attempts: 1, error: error ? String(error).slice(0, 300) : null,
  }]);
  if (e) console.warn('[landing-pages] alert log failed:', e.code);
};

/**
 * E-mail ONE alert about a lead to the page owner. The only recipient is the owner's primary, VERIFIED Clerk address, looked up
 * server-side (never taken from the request or the settings), so this cannot be used to mail anyone else. The body is built by
 * buildLeadEmail, which escapes every submitted value. At most MAX_OWNER_ALERTS_PER_HOUR per page; every outcome, failures and
 * suppressed alerts included, is written to the delivery log the Leads tab shows. Never throws.
 * @returns {Promise<{ via: 'owner-email', ok: boolean, error: string|null }>}
 */
export async function alertOwner(db, { pageId, ownerId, data, kind = 'lead-form', test = false }, { adapter = getEmailAdapter(), nowFn = () => Date.now(), newId = () => crypto.randomUUID() } = {}) {
  const id = newId();
  const done = async (host, ok, error) => { try { await alertLog(db, ownerId, pageId, host, ok, error, id); } catch { /* logged best effort */ } return { via: 'owner-email', ok, error: error || null }; };
  try {
    if (String(ownerId).startsWith('guest_')) return { via: 'owner-email', ok: false, error: 'guest pages have no verified e-mail' };
    if (!adapter?.configured) return await done(OWNER_ALERT_HOST, false, 'e-mail sending is not set up on this server');
    const since = new Date(nowFn() - 3600_000).toISOString();
    const recent = await db.from('webhook_deliveries').select('id').eq('project_id', pageId).eq('url_host', OWNER_ALERT_HOST).gte('created_at', since).limit(MAX_OWNER_ALERTS_PER_HOUR + 1);
    if (recent.error) return await done(OWNER_ALERT_HOST, false, 'could not check the hourly limit');
    if ((recent.data || []).length >= MAX_OWNER_ALERTS_PER_HOUR) return await done(OWNER_ALERT_LIMITED_HOST, false, `not sent: limit of ${MAX_OWNER_ALERTS_PER_HOUR} alert e-mails per hour reached`);
    const to = await adapter.resolveRecipient(ownerId);
    if (to && typeof to === 'object' && to.transient) return await done(OWNER_ALERT_HOST, false, 'could not look up your e-mail address, try again');
    if (!to || !isValidEmail(to)) return await done(OWNER_ALERT_HOST, false, 'your account has no verified e-mail address');
    const mail = buildLeadEmail(kind, data);
    const res = await adapter.send({ to, subject: test ? `[Test] ${mail.subject}` : mail.subject, text: mail.text, html: mail.html, idempotencyKey: `lead-alert:${id}` });
    return await done(OWNER_ALERT_HOST, !!res?.ok, res?.ok ? null : `send failed (${res?.error || 'unknown'})`);
  } catch (err) {
    return await done(OWNER_ALERT_HOST, false, `send failed (${err?.name || 'error'})`);
  }
}

async function maybeAlertOwner(db, { pageId, ownerId, data, kind }, alertDeps) {
  try {
    const { data: row } = await db.from('landing_page_form_settings').select('settings').eq('page_id', pageId).maybeSingle();
    if (row?.settings?.emailOwner !== true) return null;
    return await alertOwner(db, { pageId, ownerId, data, kind }, alertDeps);
  } catch { return { via: 'owner-email', ok: false, error: 'alert failed' }; }
}

/** "Send test alert": one sample e-mail to the owner's verified address, through the same limits and log. */
export async function testOwnerAlert(db, userId, pageId, alertDeps = {}) {
  await getOwnedPage(db, userId, pageId);
  return alertOwner(db, { pageId, ownerId: userId, data: { EMAIL: 'test@example.com', NAME: 'Test lead' }, kind: 'lead-form', test: true }, alertDeps);
}

/** The latest delivery results (webhooks and owner alerts) for one page, newest first, for the Leads tab. */
export async function recentDeliveries(db, userId, pageId) {
  await getOwnedPage(db, userId, pageId);
  const { data, error } = await db.from('webhook_deliveries').select('delivery_id, url_host, ok, http_status, attempts, error, created_at').eq('project_id', pageId).eq('clerk_user_id', userId).order('created_at', { ascending: false }).limit(10);
  dbFail(error, 'Could not load the delivery log');
  return (data || []).map((d) => ({ id: d.delivery_id, channel: d.url_host === OWNER_ALERT_HOST || d.url_host === OWNER_ALERT_LIMITED_HOST ? 'email' : 'webhook', host: d.url_host === OWNER_ALERT_HOST || d.url_host === OWNER_ALERT_LIMITED_HOST ? 'your e-mail' : d.url_host, ok: !!d.ok, status: d.http_status ?? null, attempts: d.attempts ?? 1, error: d.error || null, at: d.created_at }));
}

// ------------------------------------------------------------------ heat samples

/** Public: a few clicks / scroll steps / watched seconds from a published page (validated again in SQL). */
export async function recordHeat(db, pageId, body) {
  if (!validPageId(pageId)) throw bad('BAD_PAGE', 'Bad page id');
  const session = String(body?.session || '');
  if (!SESSION_RE.test(session)) throw bad('BAD_SESSION', 'Bad session');
  const events = Array.isArray(body?.events) ? body.events.slice(0, 40) : [];
  if (!events.length) return;
  const claimed = typeof body?.contactId === 'string' && CONTACT_ID_RE.test(body.contactId) ? body.contactId : null;
  // Only a page that is open to visitors right now (published, inside its schedule, not private) collects samples, and only a contact of this page is recorded.
  if (!(await pageAcceptsVisitors(db, pageId))) return;
  const contactId = await knownContactId(db, pageId, claimed);
  const { error } = await db.rpc('record_page_heat', { p_page_id: pageId, p_session: session, p_events: events, p_contact_id: contactId });
  dbFail(error, 'Could not record');
}

const rows = (r) => { dbFail(r.error, 'Could not load the heat maps'); return Array.isArray(r.data) ? r.data : []; };

export async function pageHeat(db, userId, pageId, { days = 30, viewport = 'all' } = {}) {
  await getOwnedPage(db, userId, pageId);
  const d = Math.max(1, Math.min(365, Number(days) || 30));
  const range = { p_from: new Date(Date.now() - d * 86400000).toISOString(), p_to: new Date().toISOString(), p_viewport: ['mobile', 'tablet', 'desktop'].includes(viewport) ? viewport : null };
  const [clicks, scroll, watch, contacts] = await Promise.all([
    db.rpc('page_heat_clicks_for', { p_owner: userId, p_page_id: pageId, ...range }),
    db.rpc('page_heat_scroll_for', { p_owner: userId, p_page_id: pageId, ...range }),
    db.rpc('page_heat_watch_for', { p_owner: userId, p_page_id: pageId, ...range }),
    db.rpc('page_heat_by_contact_for', { p_owner: userId, p_page_id: pageId }),
  ]);
  const n = (v) => Number(v) || 0;
  return {
    clicks: rows(clicks).map((r) => ({ cx: n(r.cx), cy: n(r.cy), clicks: n(r.clicks), sessions: n(r.sessions) })),
    scroll: rows(scroll).map((r) => ({ depth: n(r.depth), sessions: n(r.sessions), totalSessions: n(r.total_sessions) })),
    watch: rows(watch).map((r) => ({ sec: n(r.sec), plays: n(r.plays), sessions: n(r.sessions) })),
    contacts: rows(contacts).map((r) => ({ contactId: r.contact_id, sessions: n(r.sessions), clicks: n(r.clicks), maxScroll: n(r.max_scroll), watchedSeconds: n(r.watched_seconds), lastSeen: r.last_seen || null })),
  };
}

// ------------------------------------------------------------------ leads list

/** The page's leads, newest first, each matched to the personal link it came from. */
export async function pageLeads(db, userId, pageId) {
  await getOwnedPage(db, userId, pageId);
  const load = (cols) => db.from('landing_page_leads').select(cols).eq('page_id', pageId).order('created_at', { ascending: false }).limit(2000);
  const contactsP = listContacts(db, userId, pageId);
  // Columns added by later migrations (reply_review: 20261216100000, attribution: 20261210120000) may not exist yet: read the list the older way.
  let data = null; let error = null;
  for (const cols of ['id, contact_id, data, kind, created_at, attribution, reply_review', 'id, contact_id, data, kind, created_at, attribution', 'id, contact_id, data, kind, created_at']) {
    ({ data, error } = await load(cols));
    if (!error) break;
  }
  const contacts = await contactsP;
  dbFail(error, 'Could not load the leads');
  const byId = new Map(contacts.map((c) => [c.id, c.fields || {}]));
  return withRepeatCounts(data || []).map((l) => {
    const f = l.contact_id ? byId.get(l.contact_id) : null;
    const who = !l.contact_id ? 'Direct visit' : ([f?.firstname, f?.lastname].filter(Boolean).join(' ') || f?.company || `Link ${String(l.contact_id).slice(0, 6)}`);
    return { id: l.id, contactId: l.contact_id || null, who, kind: l.kind || 'lead-form', createdAt: l.created_at, answers: l.data || {}, attribution: l.attribution && typeof l.attribution === 'object' ? l.attribution : null, repeatCount: Number(l.repeat_count) || 0, replyReview: reviewOf(l.reply_review) };
  });
}
