// src/lib/outreach/thumb/fitText.js
//
// Automatic text fitting: the largest font size at which a line of words fits a box in at most N lines, shrinking
// toward a readable minimum, and shortening with "…" only as a last resort. `measure(text, size)` returns the width in
// pixels (a canvas measureText in the browser, a stub in tests), so this module has no canvas dependency.

/** Break text into lines that fit `maxWidth` at `size`. Words longer than a line are cut by characters. */
export function breakLines(measure, text, size, maxWidth) {
  const words = String(text ?? '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  const push = () => { if (line) lines.push(line); line = ''; };
  for (const word of words) {
    let w = word;
    // A single word wider than the box: split it.
    while (measure(w, size) > maxWidth && w.length > 1) {
      let cut = w.length - 1;
      while (cut > 1 && measure(w.slice(0, cut), size) > maxWidth) cut -= 1;
      push();
      lines.push(w.slice(0, cut));
      w = w.slice(cut);
    }
    const next = line ? `${line} ${w}` : w;
    if (!line || measure(next, size) <= maxWidth) line = next; else { push(); line = w; }
  }
  push();
  return lines;
}

/**
 * Fit text into { maxWidth, maxHeight }.
 * @returns {{ size:number, lines:string[], truncated:boolean, shrunk:boolean, width:number, height:number, fits:boolean }}
 *   `truncated` = words were dropped and "…" added; `shrunk` = the size is below maxSize; `fits` = the result is inside the box.
 */
export function fitText(measure, text, { maxWidth, maxHeight = Infinity, maxLines = 2, maxSize = 48, minSize = 18, lineHeight = 1.2 } = {}) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return { size: maxSize, lines: [], truncated: false, shrunk: false, width: 0, height: 0, fits: true };
  const hi = Math.max(minSize, maxSize);
  for (let size = Math.floor(hi); size >= minSize; size -= 1) {
    const lines = breakLines(measure, clean, size, maxWidth);
    const height = lines.length * size * lineHeight;
    if (lines.length <= maxLines && height <= maxHeight) {
      return { size, lines, truncated: false, shrunk: size < Math.floor(hi), width: Math.max(...lines.map((l) => measure(l, size))), height, fits: true };
    }
  }
  // Still too long at the smallest size: keep what fits and end with "…".
  const size = minSize;
  let lines = breakLines(measure, clean, size, maxWidth);
  const rows = Math.max(1, Math.min(maxLines, Math.floor(maxHeight / (size * lineHeight)) || 1));
  lines = lines.slice(0, rows);
  let last = lines[lines.length - 1] || '';
  while (last && measure(`${last}…`, size) > maxWidth) last = last.slice(0, -1);
  lines[lines.length - 1] = `${last.trimEnd()}…`;
  const height = lines.length * size * lineHeight;
  return { size, lines, truncated: true, shrunk: true, width: Math.max(...lines.map((l) => measure(l, size))), height, fits: height <= maxHeight };
}
