// handoff.js
//
// "Preview and approve" from a demo card's sidebar opens the full personalization modal on step 4 for THAT card's
// demo, with the details the visitor typed. DemoMediaCard registers a handler per demo slug (it owns the
// modal context), and the vanilla sidebar looks it up by the frame's slug.

import { sanitizeInputs } from './recipes.js';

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

export function defaultPreviewApprove(frame, state, trigger) {
  const fn = handlers.get(frame.dataset.pzSlug);
  return Promise.resolve(fn ? fn(state, trigger) : false);
}
