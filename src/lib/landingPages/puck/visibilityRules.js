/**
 * The pure (no React) half of section visibility, so a Server Component can use it.
 *
 *   visibilityOf(showWhen)                 plain `showWhen` -> { devices, when } for isVisible
 *   filterHiddenSections(data, ctx)        a COPY of the Puck data without the sections the viewer must not receive
 *
 * Privacy: a hidden section's text must never be in the page the server sends, so the rules that can be decided on
 * the server (personal link, contact fields, company, city, date windows) are decided there. Device rules are left
 * to CSS on purpose: they hide nothing private, only what does not fit the screen.
 */
import { RULE_KEYS, RULE_OPS, DEVICES, isVisible } from '../enhance/variants.js';

export const TOKEN_KEYS = RULE_KEYS.filter((k) => !['device', 'personalLink', 'now'].includes(k));
export const TOKEN_OPS = RULE_OPS.filter((o) => !['before', 'after'].includes(o));

const isoDate = (v) => { const t = Date.parse(String(v || '').trim()); return Number.isFinite(t) ? new Date(t).toISOString() : ''; };

/**
 * Plain `showWhen` -> { devices, when } for isVisible, or null when nothing restricts the section.
 * `devices` holds the devices it IS shown on (omitted when all three).
 */
export function visibilityOf(sw) {
  if (!sw || typeof sw !== 'object') return null;
  const devices = DEVICES.filter((d) => sw[d] !== false);
  const conds = [];
  if (sw.personal === 'yes') conds.push({ key: 'personalLink', op: 'equals', value: 'true' });
  if (sw.personal === 'no') conds.push({ key: 'personalLink', op: 'equals', value: 'false' });
  if (TOKEN_KEYS.includes(sw.key) && TOKEN_OPS.includes(sw.op || 'equals')) {
    const op = sw.op || 'equals';
    const raw = String(sw.value ?? '');
    conds.push({ key: sw.key, op, value: op === 'in' ? raw.split(',').map((x) => x.trim()).filter(Boolean) : raw });
  }
  const after = isoDate(sw.after); const before = isoDate(sw.before);
  if (after) conds.push({ key: 'now', op: 'after', value: after });
  if (before) conds.push({ key: 'now', op: 'before', value: before });
  const restricted = devices.length < DEVICES.length;
  if (!restricted && !conds.length) return null;
  return { ...(restricted ? { devices } : {}), ...(conds.length === 1 ? { when: conds[0] } : conds.length ? { when: { all: conds } } : {}) };
}

const isComponent = (x) => x && typeof x === 'object' && typeof x.type === 'string' && x.props && typeof x.props === 'object';
const isSlot = (v) => Array.isArray(v) && v.length > 0 && v.every(isComponent);

/**
 * Remove every section the viewer may not see (nested ones too) from a copy of the Puck data. Only the non-device part
 * of the rule is tested here. `ctx` = { tokens, personalLink, now }, the same values the client uses.
 * A section hidden on the server is gone from the serialized page; it cannot be read from the HTML or the data.
 */
export function filterHiddenSections(data, ctx = {}) {
  if (!data || typeof data !== 'object') return data;
  const view = { tokens: ctx.tokens || {}, personalLink: ctx.personalLink === true, now: ctx.now ?? Date.now() };
  const keep = (c) => {
    const vis = visibilityOf(c.props.showWhen);
    return !(vis && vis.when && !isVisible({ when: vis.when }, view));
  };
  const clean = (list) => list.filter(keep).map((c) => {
    const props = {};
    for (const [k, v] of Object.entries(c.props)) props[k] = isSlot(v) ? clean(v) : v;
    return { ...c, props };
  });
  const out = { ...data };
  if (Array.isArray(data.content)) out.content = clean(data.content);
  if (data.zones && typeof data.zones === 'object') {
    out.zones = Object.fromEntries(Object.entries(data.zones).map(([k, v]) => [k, Array.isArray(v) ? clean(v.filter(isComponent)) : v]));
  }
  return out;
}
