/**
 * Landing pages: server-side data layer. Every function takes a Supabase service-role client (`db`)
 * and, for owner calls, the Clerk user id, and scopes every query to that owner. Public calls only
 * ever see PUBLISHED pages. Nothing here trusts browser input: configs go through sanitizeConfig,
 * ids through regexes, URLs through the https-only checks.
 */
import { sanitizeConfig, safeImageUrl, PUBLIC_TOKEN_KEYS } from '../templates.js';
import { PAGE_ID_RE, CONTACT_ID_RE, PAGE_EVENT_KINDS, makeSlug, makeContactId } from '../ids.js';
import { CONTACT_FIELDS, MAX_CONTACTS_PER_IMPORT } from '../csv.js';
import { sanitizeSavedProfile } from '../enhance/savedProfile.js';
import { storableVariant, MAX_STORED_FIELDS_BYTES } from '../enhance/variants.js';
import { HttpError } from './errors.js';
import { storeLead } from './leadStore.js';
import { removePageReplies } from './replyStorage.js';
import { knownContactId } from './knownContact.js';
import { sanitizeLeadAttribution } from './attribution.js';
import { sanitizeVideoSlot } from '../enhance/embedProviders.js';
import { withPrivateData } from './privateData.js';
import { assertPublishable, assertPublishSettings, assertNoNewCritical } from './publishGate.js';
import { accessFor } from '../enhance/publishing.js';
import { scheduleColumns, withScheduleColumns } from './scheduleColumns.js';
import { assertSlugAllowed, isMissingSlugColumn, isSlugConflict, markSlugColumnMissing, markSlugColumnPresent, slugColumnKnownMissing, slugKey, slugOfConfig, SLUG_TAKEN_MESSAGE } from './slugs.js';

export const OWNER_COLUMNS = 'id, title, video_url, poster_url, duration, source, config, published, view_count, created_at, updated_at';
// `published` must stay in this list: accessFor() treats a row without it as unpublished and every non-owner would get a 404.
export const PUBLIC_COLUMNS = 'id, title, video_url, poster_url, duration, config, published, updated_at';

export { HttpError };
const bad = (code, message) => new HttpError(400, code, message);
const notFound = () => new HttpError(404, 'NOT_FOUND', 'Page not found');
const dbFail = (error, fallback) => { if (error) throw new HttpError(500, 'DB_ERROR', fallback || error.message); };

const isHttps = (v) => typeof v === 'string' && v.length <= 2048 && /^https:\/\//i.test(v);

export function validPageId(id) { return typeof id === 'string' && PAGE_ID_RE.test(id); }

// ------------------------------------------------------------------ owner

export async function listPages(db, userId) {
  const { data, error } = await db.from('landing_pages').select(OWNER_COLUMNS).eq('clerk_user_id', userId).order('updated_at', { ascending: false }).limit(200);
  dbFail(error, 'Could not load your pages');
  return withPrivateData(db, userId, data || []);
}

export async function getOwnedPage(db, userId, id) {
  if (!validPageId(id)) throw notFound();
  const { data, error } = await db.from('landing_pages').select(OWNER_COLUMNS).eq('id', id).eq('clerk_user_id', userId).maybeSingle();
  dbFail(error);
  if (!data) throw notFound();
  return withPrivateData(db, userId, data);
}

export async function createPage(db, userId, input = {}) {
  if (!isHttps(input.videoUrl)) throw bad('BAD_VIDEO_URL', 'The video needs a permanent https link before it can be published');
  const videoUrl = sanitizeVideoSlot(input.videoUrl);   // a YouTube / Vimeo / Wistia video is kept in its canonical form; another address on those sites is refused
  if (!videoUrl) throw bad('BAD_VIDEO_URL', 'That address is not a video YouTube, Vimeo or Wistia can show. Paste the video\'s own address.');
  const duration = Number(input.duration);
  const row = {
    id: makeSlug(10),
    clerk_user_id: userId,
    title: String(input.title || 'Untitled page').slice(0, 200),
    video_url: videoUrl,
    poster_url: safeImageUrl(input.posterUrl) || null,
    duration: Number.isFinite(duration) && duration >= 0 ? duration : null,
    source: input.source && typeof input.source === 'object' && !Array.isArray(input.source) ? input.source : {},
    config: sanitizeConfig(input.config),
    published: false,
  };
  const { data, error } = await db.from('landing_pages').insert(row).select(OWNER_COLUMNS).single();
  dbFail(error, 'Could not create the page');
  return withPrivateData(db, userId, data);
}

export async function updatePage(db, userId, id, patch = {}) {
  const current = await getOwnedPage(db, userId, id);
  const row = {};
  if ('title' in patch) row.title = String(patch.title || 'Untitled page').slice(0, 200);
  if ('config' in patch) {
    row.config = sanitizeConfig(patch.config);
    // The business-profile revision only goes up: variants approved against it can then be told apart from newer profiles.
    const prior = Math.max(Number(current.config?.profileRevision) || 0, Number(current.config?.businessProfile?.revision) || 0);
    if (prior > (row.config.profileRevision || 0)) row.config.profileRevision = prior;
    // The saved business profile (private research, approvals, rights): kept when a save does not mention it (an older tab, another
    // tool saving the page), removed only by an explicit null, and its revision never goes down.
    const explicit = !!patch.config && typeof patch.config === 'object' && 'businessProfile' in patch.config;
    const kept = row.config.businessProfile || (explicit ? null : sanitizeSavedProfile(current.config?.businessProfile));
    if (kept) row.config.businessProfile = sanitizeSavedProfile(kept, { minRevision: Number(current.config?.businessProfile?.revision) || 0 });
    else if (explicit) row.config.businessProfile = null; // JSON null is how the private-data trigger is told to remove the stored copy
    else delete row.config.businessProfile;
    if (row.config.businessProfile && row.config.businessProfile.revision > (row.config.profileRevision || 0)) row.config.profileRevision = row.config.businessProfile.revision;
  }
  if ('posterUrl' in patch) row.poster_url = safeImageUrl(patch.posterUrl) || null;
  if ('published' in patch) row.published = !!patch.published;
  if (!Object.keys(row).length) throw bad('NOTHING_TO_UPDATE', 'Nothing to update');
  // Publish enforcement (VP-044/105/134). Only publishing is gated; drafts and unpublishing always save.
  const live = 'published' in row ? row.published : !!current.published;
  let claim; // undefined = leave the slug column alone; '' = release it; otherwise claim this name
  if ('config' in patch) {
    const rawPublish = patch.config && typeof patch.config === 'object' ? patch.config.publish : undefined;
    assertSlugAllowed(rawPublish?.slug);
    if (live) assertPublishSettings(rawPublish);
    claim = slugOfConfig(row.config);
  }
  const gatePage = { video_url: current.video_url, title: row.title ?? current.title, poster_url: 'poster_url' in row ? row.poster_url : current.poster_url };
  if (row.published === true) assertPublishable({ config: row.config ?? current.config, page: gatePage });
  // A page that is ALREADY live may not be saved into a state with a critical problem it did not have before (an API caller sending only
  // `config` must not bypass the gate). Problems the page already had never block the save, and unpublishing / drafts are untouched.
  else if (live && current.published && 'config' in patch) assertNoNewCritical({ before: current.config, after: row.config, page: gatePage });
  const plainSave = (r) => db.from('landing_pages').update(r).eq('id', id).eq('clerk_user_id', userId).select(OWNER_COLUMNS).single();
  // A config save also mirrors the go-live / expiry window into its database columns (see scheduleColumns.js).
  const save = 'config' in patch ? withScheduleColumns(plainSave, scheduleColumns(row.config?.publish)) : plainSave;
  let res;
  if (claim !== undefined && !slugColumnKnownMissing()) {
    // The claim and the save are ONE statement, so a taken name saves nothing and the unique index decides races.
    res = await save({ ...row, slug: claim || null });
    if (res.error && isMissingSlugColumn(res.error)) { markSlugColumnMissing(); res = await save(row); } // migration not applied yet: the name stays in config only
    else if (res.error && isSlugConflict(res.error)) throw new HttpError(409, 'SLUG_TAKEN', SLUG_TAKEN_MESSAGE);
    else if (!res.error) markSlugColumnPresent();
  } else res = await save(row);
  dbFail(res.error, 'Could not save the page');
  return withPrivateData(db, userId, res.data);
}

export async function deletePage(db, userId, id) {
  await getOwnedPage(db, userId, id);
  // Stored video replies live outside the database, so deleting the row would orphan them: remove them first. A failure here is
  // logged and reported in the result (`warning`) but never blocks the delete.
  const replies = await removePageReplies(db, id);
  const { error } = await db.from('landing_pages').delete().eq('id', id).eq('clerk_user_id', userId);
  dbFail(error, 'Could not delete the page');
  return replies.warning ? { warning: replies.warning } : {};
}

// ------------------------------------------------------------------ public

async function readPublished(db, field, value) {
  if (field === 'slug' && slugColumnKnownMissing()) return null;
  const missing = slugColumnKnownMissing();
  const { data, error } = await db.from('landing_pages').select(missing ? PUBLIC_COLUMNS : `${PUBLIC_COLUMNS}, slug`).eq(field, value).eq('published', true).maybeSingle();
  if (error) {
    if (!isMissingSlugColumn(error)) return null;
    markSlugColumnMissing(); // migration not applied yet: serve by id, never fail the public page
    return field === 'slug' ? null : readPublished(db, field, value);
  }
  if (!missing) markSlugColumnPresent();
  return data ? publicRow(data) : null;
}

/**
 * What the public (anonymous) side may hold of a page row: the owner's private research never leaves the owner routes.
 * The business profile (contact facts, quotes not approved for use, pictures not rights-cleared) and the imported-asset
 * list are removed here, so nothing downstream of a public read can serialise them by accident.
 */
export function publicRow(row) {
  if (!row || typeof row !== 'object' || !row.config || typeof row.config !== 'object') return row;
  const { businessProfile: _profile, imports: _imports, ...config } = row.config;
  void _profile; void _imports;
  return { ...row, config };
}

/** A published page for the public route, by page id or by its custom link name (id wins). Never returns the owner id. Callers must use the returned `id`, not the key they were given. */
export async function getPublishedPage(db, key) {
  if (typeof key !== 'string') return null;
  if (validPageId(key)) { const byId = await readPublished(db, 'id', key); if (byId) return byId; }
  const slug = slugKey(key);
  return slug ? readPublished(db, 'slug', slug) : null;
}

/** Only the whitelisted personalisation fields of one contact (never email), for a published page. */
export async function getContactTokens(db, pageId, contactId) {
  if (!validPageId(pageId) || typeof contactId !== 'string' || !CONTACT_ID_RE.test(contactId)) return {};
  const page = await getPublishedPage(db, pageId);
  if (!page) return {};
  const { data } = await db.from('landing_page_contacts').select('fields').eq('id', contactId).eq('page_id', page.id).maybeSingle();
  const fields = data?.fields && typeof data.fields === 'object' ? data.fields : {};
  const out = {};
  for (const k of PUBLIC_TOKEN_KEYS) if (typeof fields[k] === 'string' && fields[k]) out[k] = fields[k].slice(0, 200);
  return out;
}

/** Is the page public to an ordinary visitor right now (published, inside its schedule, not private)? Used by every public write so a closed page collects nothing. */
export async function pageAcceptsVisitors(db, pageId, now = Date.now()) {
  let page;
  try { page = await getPublishedPage(db, pageId); } catch { return true; }   // a lookup failure is the recording call's to report, not a reason to drop the event here
  return !!page && accessFor(page, { isOwner: false, now }).allowed;
}

export async function recordEvent(db, pageId, kind, contactId) {
  if (!validPageId(pageId)) throw bad('BAD_PAGE', 'Bad page id');
  if (!PAGE_EVENT_KINDS.includes(kind)) throw bad('BAD_KIND', 'Unknown event');
  if (!(await pageAcceptsVisitors(db, pageId))) return;          // private, not yet live or ended: nothing is counted
  const contact = await knownContactId(db, pageId, contactId);   // only a contact of this page (a made-up ?c= id is not recorded)
  const { error } = await db.rpc('landing_page_record_event', { p_page_id: pageId, p_kind: kind, p_contact_id: contact });
  dbFail(error, 'Could not record the event');
}

// Answers are keyed like the timeline's List Builder / Lead Generator saves them: the box token ("FIRST NAME", "EMAIL").
const FIELD_KEY = /^[A-Za-z0-9 _.-]{1,64}$/;
const LEAD_KINDS = ['lead-form', 'list-builder', 'personalizer'];
export const safeLeadKind = (k) => (LEAD_KINDS.includes(k) ? k : 'lead-form');

/** Lead-form submission for a published page. `kind` is the form type: lead-form | list-builder | personalizer. */
export async function submitLead(db, pageId, contactId, data, kind = 'lead-form', extra = {}) {
  if (!validPageId(pageId)) throw bad('BAD_PAGE', 'Bad page id');
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw bad('BAD_DATA', 'Send the form fields');
  const clean = {};
  for (const [k, v] of Object.entries(data)) {
    if (!FIELD_KEY.test(k) || typeof v !== 'string') continue;
    const s = v.trim().slice(0, 500);
    if (s) clean[k.trim()] = s;
    if (Object.keys(clean).length >= 12) break;
  }
  if (!Object.keys(clean).length) throw bad('EMPTY', 'Fill in the form');
  // Any box that holds an e-mail address must be one (the same rule the e-mail-list step uses to find the address).
  const badMail = Object.entries(clean).find(([k, v]) => /MAIL/i.test(k) && !/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(v));
  if (badMail) throw bad('BAD_EMAIL', 'Enter a valid email');
  const page = await getPublishedPage(db, pageId);
  if (!page || !accessFor(page, { isOwner: false }).allowed) throw notFound();   // private, scheduled or ended pages take no leads
  pageId = page.id; // the key may have been a custom link name; rows are always stored under the page id
  // Honeypot: a bot filled the hidden box. Answer like a success but store and alert nothing.
  if (typeof extra?.honeypot === 'string' && extra.honeypot.trim()) return { contactId: null, data: {}, kind: safeLeadKind(kind), status: 'ignored' };
  const form = page.config?.form;
  const norm = (k) => String(k).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (form && form.enabled !== false && Array.isArray(form.fields) && kind !== 'personalizer') {
    const have = new Set(Object.keys(clean).map(norm));
    const missing = form.fields.find((f) => f && f.required && f.key && !have.has(norm(f.key)));
    if (missing) throw bad('MISSING_FIELD', `Please fill in ${String(missing.label || missing.key).slice(0, 60)}`);
  }
  if (page.config?.consent?.notice && extra?.consent === false) throw bad('CONSENT', 'Please accept the consent notice to continue');
  const contact = await knownContactId(db, pageId, contactId);
  const leadKind = safeLeadKind(kind);
  // Idempotent by submission id, repeats by the same e-mail merged, attribution stored (see leadStore.js).
  const stored = await storeLead(db, { pageId, contact, clean, kind: leadKind, submissionId: extra?.submissionId, attribution: sanitizeLeadAttribution(extra?.attribution) });
  if (stored.status === 'error') dbFail(stored.error, 'Could not save your details');
  if (stored.status === 'stored') await recordEvent(db, pageId, 'lead', contact).catch(() => {});
  return { contactId: contact, data: clean, kind: leadKind, status: stored.status };
}

// ------------------------------------------------------------------ stats

export async function pageStats(db, userId, id) {
  await getOwnedPage(db, userId, id);
  const { data, error } = await db.rpc('landing_page_stats', { p_page_id: id });
  dbFail(error, 'Could not load the stats');
  const row = Array.isArray(data) ? data[0] : data;
  const n = (v) => Number(v) || 0;
  return { views: n(row?.views), plays: n(row?.plays), completes: n(row?.completes), ctaClicks: n(row?.cta_clicks), leads: n(row?.leads), uniqueContacts: n(row?.unique_contacts), likes: n(row?.likes) };
}

// ------------------------------------------------------------------ contacts (personal links)

const CONTACT_COLUMNS = 'id, page_id, fields, external, created_at';
const cleanFields = (raw) => {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const k of CONTACT_FIELDS) {
    const v = typeof raw[k] === 'string' ? raw[k].trim().slice(0, 200) : '';
    if (v) out[k] = v;
  }
  if (out.companylogo && !/^https:\/\/\S+$/i.test(out.companylogo)) delete out.companylogo;
  return out;
};

const VARIANT_MESSAGES = {
  BAD_VARIANT: 'That personal page is not in a form that can be saved',
  VARIANT_EMPTY: 'That personal page has nothing usable to save',
  VARIANT_TOO_LARGE: 'That personal page has too much content to save',
};
/** `{ variant, profileRevision }` ready to merge into a contact's fields, or a 400. */
export function withStorableVariant(raw, profileRevision) {
  const r = storableVariant(raw, profileRevision);
  if (r.error) throw bad(r.error, VARIANT_MESSAGES[r.error]);
  return { variant: r.variant, ...(r.profileRevision ? { profileRevision: r.profileRevision } : {}) };
}
/** A contact's fields must stay under the database's size limit. */
export function fitFields(fields) {
  if (JSON.stringify(fields).length > MAX_STORED_FIELDS_BYTES) throw bad('VARIANT_TOO_LARGE', VARIANT_MESSAGES.VARIANT_TOO_LARGE);
  return fields;
}

export async function listContacts(db, userId, pageId) {
  await getOwnedPage(db, userId, pageId);
  const { data, error } = await db.from('landing_page_contacts').select(CONTACT_COLUMNS).eq('page_id', pageId).eq('clerk_user_id', userId).order('created_at', { ascending: false }).limit(5000);
  dbFail(error, 'Could not load the contacts');
  return data || [];
}

/** Adds up to MAX_CONTACTS_PER_IMPORT contacts to a page the caller owns; returns the stored rows with their ids. */
export async function addContacts(db, userId, pageId, contacts) {
  const page = await getOwnedPage(db, userId, pageId);
  if (!Array.isArray(contacts) || !contacts.length) throw bad('NO_CONTACTS', 'Add at least one contact');
  if (contacts.length > MAX_CONTACTS_PER_IMPORT) throw bad('TOO_MANY', `Import at most ${MAX_CONTACTS_PER_IMPORT} contacts at a time`);
  const profileRevision = Number(page.config?.profileRevision) || 0;
  // An optional approved `variant` per contact is validated on its own (never copied through cleanFields): a bad one rejects the batch.
  const rows = contacts
    .map((c) => ({ fields: cleanFields(c?.fields), variant: c && typeof c === 'object' && c.variant !== undefined && c.variant !== null ? withStorableVariant(c.variant, profileRevision) : null }))
    .filter((c) => Object.keys(c.fields).length)
    .map(({ fields, variant }) => ({ id: makeContactId(), page_id: pageId, clerk_user_id: userId, fields: variant ? fitFields({ ...fields, ...variant }) : fields }));
  if (!rows.length) throw bad('NO_CONTACTS', 'None of the contacts had usable fields');
  const stored = [];
  for (let i = 0; i < rows.length; i += 200) {
    const { data, error } = await db.from('landing_page_contacts').insert(rows.slice(i, i + 200)).select(CONTACT_COLUMNS);
    dbFail(error, 'Could not save the contacts');
    stored.push(...(data || []));
  }
  return stored;
}

export async function removeContact(db, userId, pageId, contactId) {
  await getOwnedPage(db, userId, pageId);
  if (typeof contactId !== 'string' || !CONTACT_ID_RE.test(contactId)) throw bad('BAD_CONTACT', 'Bad contact id');
  const { error } = await db.from('landing_page_contacts').delete().eq('id', contactId).eq('page_id', pageId).eq('clerk_user_id', userId);
  dbFail(error, 'Could not remove the contact');
}

/** Per-contact activity for a page the caller owns. */
export async function contactStats(db, userId, pageId) {
  await getOwnedPage(db, userId, pageId);
  const { data, error } = await db.rpc('landing_page_events_by_contact', { p_page_id: pageId });
  dbFail(error, 'Could not load the activity');
  const n = (v) => Number(v) || 0;
  return (data || []).map((r) => ({ contactId: r.contact_id, views: n(r.views), plays: n(r.plays), maxProgress: n(r.max_progress), completes: n(r.completes), ctaClicks: n(r.cta_clicks), leads: n(r.leads), lastSeen: r.last_seen || null }));
}
