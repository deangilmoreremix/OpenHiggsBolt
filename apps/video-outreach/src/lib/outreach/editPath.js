// src/lib/outreach/editPath.js
//
// Which render path "Apply edits" takes. The quick path (trims, cuts, clips before/after) re-muxes segments and cannot run the
// FFmpeg finishing pass, so anything that needs that pass (noise removal with the model, bass/treble, speed, split/reorder, freeze
// frame, loudness) or the timeline renderer (look, captions, text, music, voiceovers, B-roll, transitions) must send the edit down the full path.
// Before this was shared, an edit whose only change was a finishing touch (for example noise removal) took the quick path and was
// silently not applied.
import { finishWanted } from './finishFilters.js';

/**
 * @param {object} edit   a normalized recipe
 * @param {{ blank: object, isPersonal: (o:any)=>boolean }} deps  blankEdit() and isPersonal from editTools.js
 */
export function isCutsOnly(edit, { blank, isPersonal }) {
  const b = blank;
  return JSON.stringify([edit.look, edit.audio, edit.captions.burn, edit.transition, edit.quality]) === JSON.stringify([b.look, b.audio, false, 'none', 'standard'])
    && !finishWanted(edit.finish)
    && !edit.overlays.some((o) => !isPersonal(o)) && !edit.broll.some((o) => !isPersonal(o));
}
