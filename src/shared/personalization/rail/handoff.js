// handoff.js
//
// "Preview and approve" from a demo card's sidebar opens the full personalization modal on step 4 for THAT card's
// demo, with the details the visitor typed. DemoMediaCard registers a handler per demo slug (it owns the
// modal context), and the vanilla sidebar looks it up by the frame's slug.

import { sanitizeInputs } from './recipes.js';
import { emptyAssets } from '../practice/practiceInput.js';

const handlers = new Map();

export function registerPreviewApprove(slug, fn) {
  handlers.set(slug, fn);
  return () => { if (handlers.get(slug) === fn) handlers.delete(slug); };
}

/** Sidebar fields -> the modal's client profile. */
export function clientFromDetails({ inputs = {}, website = '' } = {}) {
  const v = sanitizeInputs(inputs);
  const client = {};
  if (v.firstName) client.name = v.firstName;
  if (v.company) client.businessName = v.company;
  // Role and the offer/message feed the editor's headline and offer layers (same mapping as the practice studio).
  if (v.title) client.productService = v.title;
  if (v.painPoint) { client.callToAction = v.painPoint; client.offer = v.painPoint; }
  if (website) client.website = website;
  return client;
}

/** The discovered logo, as the editor's starting asset library (undefined when there is none). */
export function assetsFromDetails({ brand = null } = {}) {
  return brand?.logo ? emptyAssets(brand.logo) : undefined;
}

/** The colour picked in the sidebar becomes the editor's brand colour, so step 4 matches what the visitor saw. */
export function brandColorsFromDetails({ brand = null } = {}) {
  return /^#[0-9a-f]{6}$/i.test(brand?.accent || '') ? { primary: brand.accent } : undefined;
}

/**
 * @param {{previewSettings?: object}} [studio]  what the practice studio already built; seeds the modal's preview once.
 *   The rail passes nothing, and its handlers are then called exactly as before.
 */
export function defaultPreviewApprove(frame, state, trigger, studio) {
  const fn = handlers.get(frame.dataset.pzSlug);
  return Promise.resolve(fn ? (studio ? fn(state, trigger, studio) : fn(state, trigger)) : false);
}

/** True when the card's demo registered a full-editor hand-off (studio tour frames have none, so the button stays hidden). */
defaultPreviewApprove.available = (frame) => handlers.has(frame.dataset.pzSlug);
