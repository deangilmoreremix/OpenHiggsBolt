// Caption cues for a reel from a transcript of its voiceover. The words on screen are the WRITTEN line (so names, accents and "$12"
// are spelled right); the transcript only supplies when each word is said. Written words are matched to transcribed words in order
// (a small sequence alignment, so a misheard name or a split number does not shift everything after it), and any written word with no
// match gets a time between its neighbours. Pure functions, no Remotion.
import type { CaptionCue } from '@/shared/personalization/preview/captions';

export type TimedWord = { text: string; start: number; end: number };

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');

// 0 (different) .. 1 (same), from edit distance on the normalised words
function similarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const m = a.length;
  const n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[n] / Math.max(m, n);
}

const GAP = 0.55; // cost of a word with no partner
const MATCH_BELOW = 0.6; // similarity under this is not treated as the same word

/** For each written word, the index of the transcribed word it was said as, or -1. */
export function alignWords(written: string[], spoken: string[]): number[] {
  const a = written.map(norm);
  const b = spoken.map(norm);
  const m = a.length;
  const n = b.length;
  const cost = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  const back = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0)); // 0 diag, 1 up (written unmatched), 2 left (spoken unmatched)
  for (let i = 1; i <= m; i++) { cost[i][0] = i * GAP; back[i][0] = 1; }
  for (let j = 1; j <= n; j++) { cost[0][j] = j * GAP; back[0][j] = 2; }
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const diag = cost[i - 1][j - 1] + (1 - similarity(a[i - 1], b[j - 1]));
      const up = cost[i - 1][j] + GAP;
      const left = cost[i][j - 1] + GAP;
      const best = Math.min(diag, up, left);
      cost[i][j] = best;
      back[i][j] = best === diag ? 0 : best === up ? 1 : 2;
    }
  }
  const map = new Array<number>(m).fill(-1);
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    const step = back[i][j];
    if (step === 0) { if (similarity(a[i - 1], b[j - 1]) >= MATCH_BELOW) map[i - 1] = j - 1; i--; j--; }
    else if (step === 1) i--;
    else j--;
  }
  return map;
}

/** When each written word is said: matched words take the transcript's times, the rest are spread between their neighbours. */
export function timeWords(written: string[], spoken: TimedWord[], voiceSeconds: number): { start: number; end: number }[] {
  const map = alignWords(written, spoken.map((w) => w.text));
  const t = written.map((_, i) => (map[i] >= 0 ? { start: spoken[map[i]].start, end: spoken[map[i]].end } : null));
  let i = 0;
  while (i < t.length) {
    if (t[i]) { i++; continue; }
    let k = i;
    while (k < t.length && !t[k]) k++;
    const from = i > 0 ? t[i - 1]!.end : 0;
    const to = k < t.length ? t[k]!.start : voiceSeconds;
    const span = Math.max(0, to - from);
    const lens = written.slice(i, k).map((w) => Math.max(1, norm(w).length));
    const total = lens.reduce((x, y) => x + y, 0);
    let at = from;
    for (let q = i; q < k; q++) {
      const len = (lens[q - i] / total) * span;
      t[q] = { start: at, end: at + len };
      at += len;
    }
    i = k;
  }
  // monotonic and never longer than the voiceover
  let prevEnd = 0;
  return t.map((w) => {
    const start = Math.max(prevEnd, Math.min(w!.start, voiceSeconds));
    const end = Math.max(start + 0.05, Math.min(w!.end, voiceSeconds));
    prevEnd = start;
    return { start, end };
  });
}

/**
 * Cues of about `perCue` words (a sentence end closes a cue once it has 3 or more), each with exact word times.
 * `offset` is when the voiceover starts in the reel; a cue stays up until the next one starts (or a short hold after its last word).
 */
export function cuesFromVoiceover(script: string, spoken: TimedWord[], voiceSeconds: number, offset: number, perCue = 5, holdAfter = 0.4): CaptionCue[] {
  const written = script.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (!written.length) return [];
  const times = timeWords(written, spoken, voiceSeconds);
  const groups: number[][] = [];
  let cur: number[] = [];
  written.forEach((w, i) => {
    cur.push(i);
    if (cur.length >= perCue || (/[.!?]$/.test(w) && cur.length >= Math.ceil(perCue / 2))) { groups.push(cur); cur = []; }
  });
  if (cur.length) { if (groups.length && cur.length < 3) groups[groups.length - 1].push(...cur); else groups.push(cur); }
  return groups.map((g, gi) => {
    const first = times[g[0]];
    const last = times[g[g.length - 1]];
    const next = groups[gi + 1] ? times[groups[gi + 1][0]].start : Infinity;
    const start = offset + first.start;
    const end = offset + Math.min(next, last.end + holdAfter);
    return {
      id: `cue_${gi}`,
      start,
      end: Math.max(end, start + 0.2),
      text: g.map((i) => written[i]).join(' '),
      words: g.map((i) => ({ text: written[i], start: offset + times[i].start, end: offset + times[i].end })),
    };
  });
}
