/**
 * Editor-side helpers for the eight standard call-to-action buttons (CTA_PRESETS in templates.js).
 * A preset fills the label and decides which kind of destination is expected; both stay editable.
 */
import { CTA_PRESETS, ctaHref } from '../templates.js';

/** Button texts that are only a placeholder (a new button, the bottom bar's starting text): picking a button type replaces them. Anything else is the owner's own words and is kept. */
export const PLACEHOLDER_LABELS = Object.freeze(['Button', 'Book a Free Consultation']);

export const presetById = (id) => CTA_PRESETS.find((p) => p.id === id) || null;

const PLACEHOLDER = {
  calendar: 'https://calendly.com/your-name/intro',
  phone: '+1 555 123 4567',
  email: 'hello@yourbusiness.com',
  link: 'https://yourbusiness.com',
  form: '#lead',
};
const ERROR = {
  calendar: 'Enter a booking page link starting with https:// (Calendly, Cal.com, Google Calendar...).',
  phone: 'Enter a phone number such as +1 555 123 4567.',
  email: 'Enter an email address such as hello@yourbusiness.com.',
  link: 'Enter a link starting with https:// (or mailto:, tel: or #lead).',
};
export const ctaPlaceholder = (id) => PLACEHOLDER[presetById(id)?.kind] || PLACEHOLDER.link;

/** The safe stored value for a destination typed for this preset ('#lead' for form presets), or '' when it is not valid. */
export function ctaDestination(id, value) {
  const p = presetById(id);
  if (!p) return String(value ?? '').trim();
  if (p.kind === 'form') return '#lead';
  return ctaHref(p.kind, value);
}

/** Inline error text for a destination, '' when it is fine or still empty. */
export function ctaDestinationError(id, value) {
  const p = presetById(id);
  if (!p || p.kind === 'form') return '';
  const v = String(value ?? '').trim();
  if (!v) return '';
  return ctaHref(p.kind, v) ? '' : ERROR[p.kind] || ERROR.link;
}

/**
 * What changes when a preset is picked: the label (unless the owner already wrote their own) and a destination that fits.
 * Picking "custom" (empty id) changes nothing else.
 */
export function presetPatch(item, id) {
  const p = presetById(id);
  if (!p) return { ctaPreset: '' };
  const label = String(item?.label ?? '').trim();
  const ownLabel = label && !CTA_PRESETS.some((x) => x.label === label) && !PLACEHOLDER_LABELS.includes(label);
  const patch = { ctaPreset: p.id, label: ownLabel ? item.label : p.label };
  if (p.kind === 'form') patch.url = '#lead';
  else if (!ctaHref(p.kind, item?.url)) patch.url = '';
  return patch;
}

/** The value to store when the owner types a destination: the cleaned link when valid (tel:, mailto:, https), else what they typed. */
export const storeDestination = (id, typed) => ctaDestination(id, typed) || String(typed ?? '');

/** The link a saved button points to: a typed phone number or address of a button type that needs one becomes tel: / mailto:; everything else is checked by SafeLink as before. */
export const buttonHref = (b) => (b?.ctaPreset && ctaDestination(b.ctaPreset, b.url)) || b?.url;
