// src/lib/outreach/thumb/variants.js
//
// Several thumbnail variations per prospect: different layouts (website, product, service, you full picture) and different opening lines.
// Pure: it only decides WHAT to make from the pictures a prospect has. Making the picture is compose.js, and the user chooses which one is used.
import { LAYOUT_IDS, LAYOUTS, missingFor } from './layouts.js';

/** Alternative opening lines (fill-in tokens as everywhere else in the studio). The campaign's own line always comes first. */
export const ALT_LINES = Object.freeze([
  '{{firstname}}, a quick idea for {{company}}',
  'A short video for {{company}}',
  'Hi {{firstname}}, this is for you',
]);

export const MAX_VARIANTS = 6;

/**
 * @param {object} p
 *   have        { site, product, service } booleans: which pictures this prospect has
 *   baseText    the campaign's thumbnail line (template)
 *   count       how many variations (1..6)
 *   preferred   layout ids to try first
 * @returns {{ id:string, layout:string, label:string, textTemplate:string, imageRole:string }[]}
 */
export function buildVariants({ have = {}, baseText = '', count = 3, preferred = [] } = {}) {
  const n = Math.max(1, Math.min(MAX_VARIANTS, Math.floor(Number(count)) || 1));
  const order = [...new Set([...preferred, 'split-product', 'split-service', 'pip-site', 'bubble-site', 'image-bubble', 'presenter'])].filter((l) => LAYOUT_IDS.includes(l));
  const usable = order.filter((l) => !missingFor(l, have));
  if (!usable.includes('presenter')) usable.push('presenter');
  const lines = [...new Set([baseText || ALT_LINES[2], ...ALT_LINES].filter(Boolean))];
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const layout = usable[i % usable.length];
    // When there are more variations than layouts, the same layout comes back with another line.
    const round = Math.floor(i / usable.length);
    const textTemplate = lines[i % lines.length];
    out.push({
      id: `v${i + 1}`,
      layout,
      label: `${LAYOUTS[layout].label}${round ? ` (line ${round + 1})` : ''}`,
      textTemplate,
      imageRole: layout === 'split-service' ? 'service' : layout === 'split-product' ? 'product' : layout === 'image-bubble' ? (have.product ? 'product' : 'service') : '',
    });
  }
  return out;
}
