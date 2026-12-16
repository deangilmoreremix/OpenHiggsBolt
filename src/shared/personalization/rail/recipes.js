// recipes.js
//
// Pure logic for the per-card personalize sidebar: sanitise what the visitor
// types and turn a demo's overlay recipe into ready-to-render text boxes.
// No DOM, no network, no paid APIs. OpenHiggsBolt has no `{{token}}` overlay
// engine, so this carries the three forms the recipes use:
//   {{key}}        the field, or nothing
//   {{d key "x"}}  the field, else "x"
//   {{up key}}     the field in capitals

export const MAX_FIELD_LENGTH = 40;
export const FIELD_KEYS = ['firstName', 'company', 'title', 'painPoint'];

export const SAMPLE_INPUTS = Object.freeze({
  firstName: 'Alex',
  company: 'Acme Co',
  title: 'Founder',
  painPoint: 'Cut your editing time in half',
});

/** Strip control characters, angle brackets and braces, collapse whitespace, cap length. */
export function sanitizeField(value, max = MAX_FIELD_LENGTH) {
  return String(value ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();
}

export function sanitizeInputs(input = {}) {
  const out = {};
  for (const key of FIELD_KEYS) out[key] = sanitizeField(input[key]);
  return out;
}

/** Recipe used by any demo without a hand-written one. */
export const DEFAULT_RECIPE = Object.freeze({
  boxes: [
    { id: 'greeting', kind: 'lower-third', position: 'bottom-left', text: 'Hi {{d firstName "there"}}, this one is for you' },
    { id: 'badge', kind: 'badge', position: 'top-right', text: '{{up company}}', requires: 'company' },
    { id: 'cta', kind: 'cta', position: 'bottom-right', text: '{{painPoint}}', requires: 'painPoint' },
  ],
});

/** slug -> hand-written recipe (none yet: every demo uses DEFAULT_RECIPE). */
export const RECIPES = {};

const TOKEN = /\{\{\s*(?:(d|up)\s+)?([A-Za-z]+)(?:\s+"([^"]*)")?\s*\}\}/g;

function fill(text, vars) {
  return String(text).replace(TOKEN, (_m, fn, key, fallback) => {
    const v = vars[key] || '';
    if (fn === 'd') return v || fallback || '';
    if (fn === 'up') return v.toUpperCase();
    return v;
  });
}

/**
 * Boxes with `requires` are dropped while that field is empty, and any box whose
 * text still contains an unresolved `{{token}}` is dropped, so a raw token never
 * reaches the video.
 */
export function resolveRecipe(recipe, input = {}) {
  const vars = sanitizeInputs(input);
  const boxes = recipe && Array.isArray(recipe.boxes) ? recipe.boxes : DEFAULT_RECIPE.boxes;
  const out = [];
  for (const box of boxes) {
    if (box.requires && !vars[box.requires]) continue;
    const text = fill(box.text, vars).trim();
    if (!text || /\{\{.*\}\}/.test(text)) continue;
    out.push({ id: box.id, kind: box.kind || 'lower-third', position: box.position || 'bottom-left', text });
  }
  return out;
}
