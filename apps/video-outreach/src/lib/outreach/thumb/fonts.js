// src/lib/outreach/thumb/fonts.js
//
// Brand fonts for thumbnails. A prospect's website names its fonts (the business profile's `brand.fonts`); we may only draw with fonts we
// are allowed to ship. So the name is MAPPED: to the same open-licence family when we bundle it (Fontsource, SIL OFL), otherwise to the
// closest bundled look (a geometric sans, a humanist sans, a serif...). A proprietary font (Helvetica Neue, Proxima Nova, Gotham...) is never
// loaded or copied; only a similar open font is used, and the result says so ("similar to ...").
// This file is pure: the files themselves are loaded by fontLoader.js.

/** Open fonts we bundle (all @fontsource packages already installed). `family` is the CSS family name the package registers. */
export const FONT_CATALOG = Object.freeze([
  { id: 'inter', family: 'Inter Variable', name: 'Inter', category: 'sans', weight: '100 900' },
  { id: 'dm-sans', family: 'DM Sans Variable', name: 'DM Sans', category: 'sans', weight: '100 1000' },
  { id: 'manrope', family: 'Manrope Variable', name: 'Manrope', category: 'sans', weight: '200 800' },
  { id: 'montserrat', family: 'Montserrat Variable', name: 'Montserrat', category: 'geometric', weight: '100 900' },
  { id: 'outfit', family: 'Outfit Variable', name: 'Outfit', category: 'geometric', weight: '100 900' },
  { id: 'plus-jakarta-sans', family: 'Plus Jakarta Sans Variable', name: 'Plus Jakarta Sans', category: 'sans', weight: '200 800' },
  { id: 'work-sans', family: 'Work Sans Variable', name: 'Work Sans', category: 'sans', weight: '100 900' },
  { id: 'figtree', family: 'Figtree Variable', name: 'Figtree', category: 'sans', weight: '300 900' },
  { id: 'onest', family: 'Onest Variable', name: 'Onest', category: 'sans', weight: '100 900' },
  { id: 'lexend', family: 'Lexend Variable', name: 'Lexend', category: 'geometric', weight: '100 900' },
  { id: 'space-grotesk', family: 'Space Grotesk Variable', name: 'Space Grotesk', category: 'tech', weight: '300 700' },
  { id: 'nunito', family: 'Nunito Variable', name: 'Nunito', category: 'rounded', weight: '200 1000' },
  { id: 'fredoka', family: 'Fredoka Variable', name: 'Fredoka', category: 'rounded', weight: '300 700' },
  { id: 'lora', family: 'Lora Variable', name: 'Lora', category: 'serif', weight: '400 700' },
  { id: 'newsreader', family: 'Newsreader Variable', name: 'Newsreader', category: 'serif', weight: '200 800' },
  { id: 'playfair-display', family: 'Playfair Display Variable', name: 'Playfair Display', category: 'display-serif', weight: '400 900' },
  { id: 'fraunces', family: 'Fraunces Variable', name: 'Fraunces', category: 'display-serif', weight: '100 900' },
  { id: 'caveat', family: 'Caveat Variable', name: 'Caveat', category: 'script', weight: '400 700' },
  // Static (single weight) display faces.
  { id: 'poppins', family: 'Poppins', name: 'Poppins', category: 'geometric', weight: '800' },
  { id: 'anton', family: 'Anton', name: 'Anton', category: 'condensed', weight: '400' },
  { id: 'bebas-neue', family: 'Bebas Neue', name: 'Bebas Neue', category: 'condensed', weight: '400' },
  { id: 'archivo-black', family: 'Archivo Black', name: 'Archivo Black', category: 'heavy', weight: '400' },
  { id: 'dm-serif-display', family: 'DM Serif Display', name: 'DM Serif Display', category: 'display-serif', weight: '400' },
  { id: 'permanent-marker', family: 'Permanent Marker', name: 'Permanent Marker', category: 'script', weight: '400' },
]);

export const DEFAULT_FONT_ID = 'inter';
const byId = new Map(FONT_CATALOG.map((f) => [f.id, f]));
export const fontById = (id) => byId.get(id) || byId.get(DEFAULT_FONT_ID);

const norm = (s) => String(s || '').toLowerCase().replace(/\bvariable\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// Well-known fonts we do NOT bundle (proprietary or not installed) and the open font that looks most like each.
const LOOKALIKES = Object.freeze({
  'helvetica': 'inter', 'helvetica neue': 'inter', 'arial': 'inter', 'sf pro': 'inter', 'sf pro display': 'inter', 'system ui': 'inter', 'segoe ui': 'inter', 'roboto': 'inter', 'open sans': 'work-sans', 'lato': 'dm-sans', 'source sans pro': 'work-sans', 'source sans 3': 'work-sans', 'ibm plex sans': 'work-sans', 'noto sans': 'inter',
  'proxima nova': 'montserrat', 'gotham': 'montserrat', 'gotham rounded': 'nunito', 'avenir': 'nunito', 'avenir next': 'nunito', 'futura': 'outfit', 'futura pt': 'outfit', 'century gothic': 'outfit', 'raleway': 'montserrat', 'nunito sans': 'nunito', 'quicksand': 'nunito', 'varela round': 'nunito',
  'circular': 'dm-sans', 'circular std': 'dm-sans', 'gill sans': 'lexend', 'trebuchet ms': 'work-sans', 'verdana': 'work-sans', 'tahoma': 'work-sans', 'calibri': 'figtree', 'cabin': 'figtree', 'mulish': 'figtree', 'rubik': 'figtree', 'karla': 'work-sans', 'barlow': 'work-sans',
  'georgia': 'lora', 'times new roman': 'newsreader', 'times': 'newsreader', 'garamond': 'newsreader', 'eb garamond': 'newsreader', 'baskerville': 'newsreader', 'merriweather': 'lora', 'pt serif': 'lora', 'source serif pro': 'newsreader', 'cambria': 'lora', 'palatino': 'newsreader',
  'didot': 'playfair display', 'bodoni': 'playfair display', 'bodoni mt': 'playfair display', 'cormorant': 'playfair display', 'cormorant garamond': 'playfair display', 'libre baskerville': 'lora', 'abril fatface': 'dm serif display',
  'impact': 'anton', 'oswald': 'anton', 'league gothic': 'bebas neue', 'bebas': 'bebas neue',
  'courier new': 'space-grotesk', 'courier': 'space-grotesk', 'jetbrains mono': 'space-grotesk', 'roboto mono': 'space-grotesk', 'consolas': 'space-grotesk', 'menlo': 'space-grotesk',
  'comic sans ms': 'fredoka', 'pacifico': 'caveat', 'dancing script': 'caveat', 'lobster': 'caveat', 'brush script mt': 'caveat',
});
const LOOKALIKE_IDS = Object.fromEntries(Object.entries(LOOKALIKES).map(([k, v]) => [k, byId.has(v) ? v : byId.get(v.replace(/\s+/g, '-'))?.id || DEFAULT_FONT_ID]));

// Keywords in an unknown font name that hint at its look.
const HINTS = [
  [/\b(mono|code|typewriter|courier)\b/, 'space-grotesk'],
  [/\b(script|hand|handwriting|brush|marker|signature|cursive)\b/, 'caveat'],
  [/\b(condensed|narrow|compressed|impact|black|heavy|ultra)\b/, 'archivo-black'],
  [/\b(round|rounded|soft)\b/, 'nunito'],
  [/\b(display|didone|bodoni|didot|high contrast)\b/, 'playfair-display'],
  [/\b(serif|garamond|roman|slab|text)\b(?!.*sans)/, 'lora'],
  [/\b(geometric|gothic|grotesk|grotesque)\b/, 'outfit'],
];

/**
 * Map a font name seen on a website (or typed by the user) to a bundled open font.
 * @returns {{ id:string, family:string, name:string, requested:string, match:'exact'|'similar'|'default', note:string }}
 *   match 'exact': the same open font; 'similar': the closest look (the font itself is not bundled); 'default': nothing to go on.
 */
export function mapBrandFont(requested) {
  const raw = String(requested || '').split(',')[0].replace(/["']/g, '').trim();
  const key = norm(raw);
  const done = (f, match, note) => ({ id: f.id, family: f.family, name: f.name, requested: raw, match, note });
  if (!key) return done(fontById(DEFAULT_FONT_ID), 'default', 'No brand font was found, so Inter is used.');
  const exact = FONT_CATALOG.find((f) => norm(f.name) === key || norm(f.family) === key || f.id === key.replace(/\s+/g, '-'));
  if (exact) return done(exact, 'exact', `${exact.name} is bundled, so the brand font is used.`);
  const alike = LOOKALIKE_IDS[key] || LOOKALIKE_IDS[key.replace(/\s+(regular|bold|light|medium|semibold|std|pro|lt|mt)$/g, '')];
  if (alike) { const f = fontById(alike); return done(f, 'similar', `${raw} cannot be used here, so ${f.name} (a similar open font) is used instead.`); }
  for (const [re, id] of HINTS) {
    if (re.test(key)) { const f = fontById(id); return done(f, 'similar', `${raw} is not available here, so ${f.name} (a similar look) is used instead.`); }
  }
  const f = fontById(DEFAULT_FONT_ID);
  return done(f, 'default', `${raw} is not available here, so ${f.name} is used instead.`);
}

/** Choose a font for a prospect: their own brand font first, then the campaign's, then Inter. `profileFonts` = brand.fonts values (strings or {value|name}). */
export function pickBrandFont({ profileFonts = [], campaignFont = '', prospectFont = '' } = {}) {
  const names = [prospectFont, ...profileFonts.map((f) => (typeof f === 'string' ? f : f?.value || f?.name || '')), campaignFont].filter((s) => String(s || '').trim());
  // An exact bundled match anywhere in the list beats a lookalike of the first.
  const maps = names.map(mapBrandFont);
  return maps.find((m) => m.match === 'exact') || maps[0] || mapBrandFont('');
}

/** The CSS font-family list for the canvas: the family, then safe system fonts. */
export const fontStackFor = (family) => `"${family}", Inter, system-ui, -apple-system, "Segoe UI", sans-serif`;

/** Canvas font shorthand: `800 40px "Inter Variable", ...`. A static font that has one weight uses that weight. */
export function canvasFont(entry, size, wanted = 800) {
  const f = typeof entry === 'string' ? FONT_CATALOG.find((x) => x.family === entry || x.id === entry) : entry;
  const [lo, hi] = String(f?.weight || '400 800').split(' ').map(Number);
  const max = hi || lo;
  const weight = Math.max(lo, Math.min(max, wanted));
  return `${weight} ${size}px ${fontStackFor(f?.family || 'Inter Variable')}`;
}
