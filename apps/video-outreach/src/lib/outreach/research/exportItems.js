// apps/video-outreach/src/lib/outreach/research/exportItems.js
//
// Copy and export of generated items ({text, sources, missing}) as plain text or CSV. Pure string building plus one guarded clipboard call.
// There is no network call and no mail call here: the only way text leaves the studio is you copying it or downloading a file yourself.

const sourceLine = (s) => (s.url ? `${s.label}: ${s.url}` : s.label);

/** Plain text for one or many items: the text, then where it came from, then what is still missing. */
export function itemsToText(items, { withSources = true } = {}) {
  return (Array.isArray(items) ? items : [items]).filter(Boolean).map((i) => {
    const parts = [`${i.label || i.kind || 'Draft'}`, i.text];
    if (withSources && i.sources?.length) parts.push(`Sources: ${i.sources.map(sourceLine).join(' | ')}`);
    if (i.missing?.length) parts.push(`Still missing: ${i.missing.join(', ')}`);
    return parts.join('\n');
  }).join('\n\n---\n\n');
}

/** A cell that a spreadsheet would run as a formula is prefixed with an apostrophe so it stays text. */
const cell = (v) => {
  let s = String(v ?? '').replace(/\r\n?/g, '\n');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const CSV_COLUMNS = Object.freeze(['prospect', 'kind', 'label', 'text', 'sources', 'missing']);

/** CSV rows for any number of prospects: [{ prospect:'Name', items:[...] }]. */
export function itemsToCsv(groups) {
  const rows = [CSV_COLUMNS.join(',')];
  for (const g of groups || []) for (const i of g.items || []) {
    rows.push([g.prospect, i.kind, i.label, i.text, (i.sources || []).map(sourceLine).join(' | '), (i.missing || []).join('; ')].map(cell).join(','));
  }
  return `${rows.join('\r\n')}\r\n`;
}

/** Copy to the clipboard when the browser allows it. Resolves false (never throws) otherwise, so the screen can tell the user to select and copy. */
export async function copyText(text, nav = typeof navigator !== 'undefined' ? navigator : null) {
  try { if (nav?.clipboard?.writeText) { await nav.clipboard.writeText(String(text ?? '')); return true; } } catch { /* denied */ }
  return false;
}
