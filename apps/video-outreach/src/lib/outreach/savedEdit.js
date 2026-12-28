// src/lib/outreach/savedEdit.js
//
// The part of the edit recipe that is saved with the draft. Kept apart from editTools.js (which is loaded lazily with the editor) so a project
// can be opened or saved BEFORE the editor tools have loaded without losing the uploaded intro and outro clips.

/**
 * The intro or outro clip as it may be saved with the draft: only one that was uploaded (an https address). A clip that is still a local
 * file (a blob: address) stops working when the page closes, so it is not saved. (VO-06: picked clips are uploaded, so they survive a reload.)
 */
export function savedClip(c) {
  const src = String(c?.src || '');
  if (!/^https:\/\/[^\s/]+/i.test(src) || src.length > 2000) return null;
  const duration = Number(c.duration);
  return { src, duration: Number.isFinite(duration) && duration > 0 ? Math.round(duration * 1000) / 1000 : 0, name: String(c.name || 'clip').slice(0, 80) };
}

/** The edit recipe as it is stored in the draft: uploaded intro/outro clips are kept, local-file ones are not. Needs no editor tools. */
export const serializeEdit = (edit) => ({ ...edit, before: savedClip(edit?.before), after: savedClip(edit?.after) });
