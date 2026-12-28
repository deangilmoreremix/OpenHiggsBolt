import fs from 'node:fs';
import { readWav, db, bestLag } from './dsp.mjs';
const R = 48000; const out = readWav(fs.readFileSync('out_a.wav')); const src = readWav(fs.readFileSync('src_a.wav')); const spans = JSON.parse(fs.readFileSync('files/spans.json'));
const rmsA = (x, a, b) => { let s = 0; let c = 0; for (let i = Math.max(0, a); i < Math.min(x.length, b); i++) { s += x[i] * x[i]; c++; } return Math.sqrt(s / Math.max(1, c)); };
// output timeline: [0,1) freeze (silent), [1,6) = src 3..8, [6,9) = src 0..3
const map = (t) => (t >= 3 && t <= 8 ? 1 + (t - 3) : t >= 0 && t <= 3 ? 6 + t : null);
const rows = [];
for (const [kind, list] of [['pause', spans.pause], ['speech', spans.speech]]) for (const [a, b] of list) { const ta = a / R, tb = b / R; const oa = map(ta), ob = map(tb); if (oa == null || ob == null || Math.abs((ob - oa) - (tb - ta)) > 0.01) continue; rows.push({ kind, src: [ta.toFixed(2), tb.toFixed(2)], srcDb: +db(rmsA(src, a, b)).toFixed(1), outDb: +db(rmsA(out, Math.round(oa * R), Math.round(ob * R))).toFixed(1) }); }
console.log(rows.map((r) => `${r.kind} src ${r.src} in ${r.srcDb} dB -> out ${r.outDb} dB`).join('\n'));
console.log('freeze window 0.1-0.9 s RMS dB:', +db(rmsA(out, 0.1 * R, 0.9 * R)).toFixed(1), '(silent expected)');
const avg = (k, f) => { const x = rows.filter((r) => r.kind === k).map(f); return +(x.reduce((a, b) => a + b, 0) / x.length).toFixed(1); };
console.log('mean pause in/out dB', avg('pause', (r) => r.srcDb), avg('pause', (r) => r.outDb), '| mean speech in/out dB', avg('speech', (r) => r.srcDb), avg('speech', (r) => r.outDb));
// order check: the mapped content of out[1..6] should correlate with src[3..8], not src[0..5]
const seg = (x, a, b) => x.subarray(Math.round(a * R), Math.round(b * R));
const lagA = bestLag(seg(src, 3, 8), seg(out, 1, 6.2), 3000, 4), lagB = bestLag(seg(src, 0, 5), seg(out, 1, 6.2), 3000, 4);
const cor = (a, b, lag) => { let s = 0, e1 = 0, e2 = 0; for (let i = 0; i < a.length; i += 3) { const j = i + lag; if (j < 0 || j >= b.length) continue; s += a[i] * b[j]; e1 += a[i] ** 2; e2 += b[j] ** 2; } return s / Math.sqrt(e1 * e2); };
console.log('out[1..6] vs src[3..8] corr', cor(seg(src, 3, 8), seg(out, 1, 6.2), lagA).toFixed(2), 'lag ms', (lagA / R * 1000).toFixed(1), '| vs src[0..5] corr', cor(seg(src, 0, 5), seg(out, 1, 6.2), lagB).toFixed(2));
