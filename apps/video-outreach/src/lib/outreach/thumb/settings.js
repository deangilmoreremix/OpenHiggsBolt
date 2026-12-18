// src/lib/outreach/thumb/settings.js
//
// The saved settings of the picture-layout thumbnails (kept inside the campaign's thumbnail settings as `composed`). Pure.
import { LAYOUT_IDS } from './layouts.js';
import { FONT_CATALOG, DEFAULT_FONT_ID } from './fonts.js';

const clamp = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };

/** @returns {{ on:boolean, variations:number, layouts:string[], fit:'cover'|'contain', focal:{x:number,y:number}, fontMode:'prospect'|'one', fontId:string }} */
export function composedSettings(c = {}) {
  const o = c && typeof c === 'object' ? c : {};
  return {
    on: !!o.on,
    variations: Math.round(clamp(o.variations, 1, 4, 1)),
    layouts: Array.isArray(o.layouts) ? o.layouts.filter((l) => LAYOUT_IDS.includes(l)).slice(0, LAYOUT_IDS.length) : [],
    fit: o.fit === 'contain' ? 'contain' : 'cover',
    focal: { x: clamp(o.focal?.x, 0, 1, 0.5), y: clamp(o.focal?.y, 0, 1, 0.5) },
    fontMode: o.fontMode === 'one' ? 'one' : 'prospect',
    fontId: FONT_CATALOG.some((f) => f.id === o.fontId) ? o.fontId : DEFAULT_FONT_ID,
  };
}
