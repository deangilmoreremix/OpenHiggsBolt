// src/lib/outreach/experience.js
//
// Personalized video preparation: ONE source video, many personalized experiences. For each prospect you can set overlay fields (their name,
// business, logo, a headline, a call to action, a product or service picture, their business background, opening and closing text), and
// optionally assign a DIFFERENT finished video to that one prospect. Fields left empty fall back to your defaults, then to what the research found.
//
// This module only decides and describes; it never calls a service. In particular it never starts paid generation (AI voice, lip-sync, video):
// those stay behind their own buttons. The text fields use the studio's existing {{tokens}} and ride in each prospect's link like the other
// researched values; the pictures reuse the existing per-prospect picture tokens (logoUrl, productImageUrl, serviceImageUrl, pageBackgroundUrl).
import { fillTemplate, contactValues } from './draft.js';

export const OVERLAY_FIELDS = Object.freeze([
  { key: 'prospectName', label: 'Prospect name', kind: 'text', token: 'expname', default: '{{firstname}}' },
  { key: 'businessName', label: 'Business name', kind: 'text', token: 'expbusiness', default: '{{company}}' },
  { key: 'logo', label: 'Logo', kind: 'image', token: 'logoUrl' },
  { key: 'headline', label: 'Headline', kind: 'text', token: 'expheadline', default: 'A few ideas for {{company}}' },
  { key: 'cta', label: 'Call to action', kind: 'text', token: 'expcta', default: 'Book a quick call' },
  { key: 'productImage', label: 'Product picture', kind: 'image', token: 'productImageUrl' },
  { key: 'serviceImage', label: 'Service picture', kind: 'image', token: 'serviceImageUrl' },
  { key: 'businessBackground', label: 'Business background', kind: 'image', token: 'pageBackgroundUrl' },
  { key: 'openingText', label: 'Opening text', kind: 'text', token: 'expopening', default: 'Hi {{firstname}}, this one is for you' },
  { key: 'closingText', label: 'Closing text', kind: 'text', token: 'expclosing', default: 'Thanks for watching, {{firstname}}' },
]);
const BY_KEY = new Map(OVERLAY_FIELDS.map((f) => [f.key, f]));
export const fieldDef = (key) => BY_KEY.get(key);

const clean = (v, max = 160) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const https = (v) => { try { const u = new URL(String(v ?? '').trim()); return u.protocol === 'https:' && !u.username && !u.password && String(v).length <= 2000 ? u.toString() : ''; } catch { return ''; } };

export function defaultPersonalized() {
  return { on: false, sourceVideoUrl: '', defaults: {}, experiences: {}, v: 1 };
}

/** A stored value with every field valid (text cleaned, pictures https only, unknown fields dropped). */
export function normalizePersonalized(p) {
  const d = defaultPersonalized(); const o = p && typeof p === 'object' ? p : {};
  const cleanFields = (f) => Object.fromEntries(OVERLAY_FIELDS.map((def) => {
    const raw = f?.[def.key];
    const v = def.kind === 'image' ? https(raw) : clean(raw);
    return v ? [def.key, v] : null;
  }).filter(Boolean));
  const experiences = {};
  for (const [id, e] of Object.entries(o.experiences && typeof o.experiences === 'object' ? o.experiences : {}).slice(0, 5000)) {
    experiences[String(id)] = { enabled: e?.enabled !== false, videoUrl: https(e?.videoUrl) || (/^blob:/.test(String(e?.videoUrl)) ? String(e.videoUrl) : ''), fields: cleanFields(e?.fields) };
  }
  return { ...d, on: !!o.on, sourceVideoUrl: https(o.sourceVideoUrl) || (/^blob:/.test(String(o.sourceVideoUrl)) ? String(o.sourceVideoUrl) : ''), defaults: cleanFields(o.defaults), experiences };
}

export function setField(p, contactId, key, value) {
  const n = normalizePersonalized(p);
  if (!BY_KEY.has(key)) return n;
  const id = String(contactId);
  const e = n.experiences[id] || { enabled: true, videoUrl: '', fields: {} };
  const fields = { ...e.fields };
  const v = BY_KEY.get(key).kind === 'image' ? https(value) : clean(value);
  if (v) fields[key] = v; else delete fields[key];
  return normalizePersonalized({ ...n, experiences: { ...n.experiences, [id]: { ...e, fields } } });
}
export function setDefault(p, key, value) {
  const n = normalizePersonalized(p);
  if (!BY_KEY.has(key)) return n;
  const defaults = { ...n.defaults };
  const v = BY_KEY.get(key).kind === 'image' ? https(value) : clean(value);
  if (v) defaults[key] = v; else delete defaults[key];
  return normalizePersonalized({ ...n, defaults });
}
/** Give ONE prospect their own finished video ('' = use the shared source video again). */
export function assignVideo(p, contactId, url) {
  const n = normalizePersonalized(p); const id = String(contactId);
  const e = n.experiences[id] || { enabled: true, videoUrl: '', fields: {} };
  return normalizePersonalized({ ...n, experiences: { ...n.experiences, [id]: { ...e, videoUrl: url || '' } } });
}
export function setEnabled(p, contactId, enabled) {
  const n = normalizePersonalized(p); const id = String(contactId);
  const e = n.experiences[id] || { enabled: true, videoUrl: '', fields: {} };
  return normalizePersonalized({ ...n, experiences: { ...n.experiences, [id]: { ...e, enabled: !!enabled } } });
}

/**
 * One prospect's experience with every field resolved.
 * `assets` = pictures the studio already has for them: { logo, productImage, serviceImage, businessBackground } (https addresses).
 * Each field says where its value came from: 'prospect' (set for them), 'default' (your default), 'research' (found automatically) or 'missing'.
 */
export function resolveExperience(p, contact, assets = {}, fallbacks = {}) {
  const n = normalizePersonalized(p);
  const exp = n.experiences[String(contact?.id)] || { enabled: true, videoUrl: '', fields: {} };
  const values = contactValues(contact || {});
  const fields = {};
  for (const def of OVERLAY_FIELDS) {
    let value = ''; let source = 'missing';
    if (def.kind === 'image') {
      if (exp.fields[def.key]) { value = exp.fields[def.key]; source = 'prospect'; }
      else if (https(assets[def.key])) { value = https(assets[def.key]); source = 'research'; }
      else if (n.defaults[def.key]) { value = n.defaults[def.key]; source = 'default'; }
    } else if (exp.fields[def.key]) { value = fillTemplate(exp.fields[def.key], values, fallbacks); source = 'prospect'; }
    else if (n.defaults[def.key]) { value = fillTemplate(n.defaults[def.key], values, fallbacks); source = 'default'; }
    else if (def.default) { value = fillTemplate(def.default, values, fallbacks); source = 'default'; }
    fields[def.key] = { value: clean(value, 400) || (def.kind === 'image' ? value : ''), source };
    if (!fields[def.key].value) fields[def.key].source = 'missing';
  }
  const videoUrl = exp.videoUrl || n.sourceVideoUrl || '';
  return { contactId: String(contact?.id ?? ''), enabled: exp.enabled !== false, videoUrl, ownVideo: !!exp.videoUrl, fields };
}

/** Text values that travel in this prospect's link ({{expheadline}} etc.), so the published player can fill the overlays for them. */
export function experienceVariables(p, contact, assets = {}, fallbacks = {}) {
  const r = resolveExperience(p, contact, assets, fallbacks);
  if (!normalizePersonalized(p).on || !r.enabled) return {};
  const out = {};
  for (const def of OVERLAY_FIELDS) if (def.kind === 'text' && r.fields[def.key].value) out[def.token] = r.fields[def.key].value;
  return out;
}
export const EXPERIENCE_TOKENS = Object.freeze(OVERLAY_FIELDS.filter((f) => f.kind === 'text').map((f) => f.token));

/**
 * The timed overlays (same shape as the editor's text / lower-third / image additions) that show the fields, for a video `seconds` long.
 * Text overlays use {{tokens}}, so one set of overlays serves every prospect. Pictures use the existing per-prospect picture tokens through
 * the scenes feature, so they are listed here only so the panel can show a plan; `scenes` says which scene settings to switch on.
 */
export function overlayPlan(seconds) {
  const T = Math.max(0, Number(seconds) || 0);
  const scenes = { logo: true, product: true, service: true, background: true };
  if (T < 3) return { overlays: [], scenes }; // too short for overlays
  const r1 = (n) => Math.round(Math.max(0, Math.min(T, n)) * 10) / 10;
  const open = Math.min(3.5, T * 0.3);
  const text = (id, token, start, end, over) => ({ id: `exp-${id}`, kind: 'text', text: `{{${token}}}`, start: r1(start), end: r1(end), color: '#FFFFFF', size: 5, background: true, left: 15, top: 11, width: 70, height: 12, ...over });
  const items = [
    text('opening', 'expopening', 0.3, open, {}),
    { id: 'exp-name', kind: 'lower', text: '{{expname}}', title: '{{expbusiness}}', start: r1(open), end: r1(open + 4), color: '#22d3ee', left: 3, top: 54, width: 40, height: 17.8 },
    text('headline', 'expheadline', open, open + 4, { top: 4, size: 4.5 }),
    text('cta', 'expcta', Math.max(open + 4, T - 6), Math.max(open + 5, T - 2.5), { top: 78, size: 5 }),
    text('closing', 'expclosing', Math.max(open + 5, T - 2.5), T, { top: 40, size: 5.5 }),
  ].filter((i) => i.end - i.start >= 0.5 && i.start < T);
  return { overlays: items, scenes };
}

/** What is missing for each prospect, in plain words. `assetsFor(contact)` returns that prospect's pictures. */
export function readiness(p, contacts = [], assetsFor = () => ({}), fallbacks = {}) {
  const n = normalizePersonalized(p);
  return (contacts || []).map((c) => {
    const r = resolveExperience(n, c, assetsFor(c) || {}, fallbacks);
    const missing = OVERLAY_FIELDS.filter((d) => r.fields[d.key].source === 'missing').map((d) => d.label);
    const notes = [];
    if (!r.videoUrl) notes.push('No video: record or choose the source video first.');
    if (r.ownVideo) notes.push('Has its own video.');
    if (!c?.email && !c?.firstName) notes.push('No name or email to personalize with.');
    // Missing pictures are simply skipped in the video (the page shows the rest); say so rather than fail.
    const imageMissing = OVERLAY_FIELDS.filter((d) => d.kind === 'image' && r.fields[d.key].source === 'missing').map((d) => d.label.toLowerCase());
    if (imageMissing.length) notes.push(`No ${imageMissing.join(', ')}: those parts are left out for this prospect.`);
    return { contactId: r.contactId, enabled: r.enabled, ready: r.enabled && !!r.videoUrl, missing, notes, experience: r };
  });
}

/** A prospect-preview description: what shows when, with the words filled in (for the panel's preview and for tests). */
export function previewTimeline(p, contact, assets, seconds, fallbacks = {}) {
  const r = resolveExperience(p, contact, assets, fallbacks);
  const plan = overlayPlan(seconds).overlays;
  const val = (token) => OVERLAY_FIELDS.find((f) => f.token === token);
  return plan.map((o) => {
    const fill = (s) => String(s || '').replace(/\{\{\s*(\w+)\s*\}\}/g, (_, t) => (val(t) ? r.fields[val(t).key].value : ''));
    return { id: o.id, kind: o.kind, start: o.start, end: o.end, text: fill(o.text), title: o.title ? fill(o.title) : '' };
  }).filter((x) => x.text);
}

/** Paid generation is never started from here. Kept as a named guard so a test (and a reader) can see the rule. */
export const STARTS_PAID_GENERATION = false;
