import fs from 'node:fs'; import { readWav, db } from './dsp.mjs';
const R = 48000; const x = readWav(fs.readFileSync('out2_a.wav'));
const goertzel = (a, b, f) => { const w = 2 * Math.PI * f / R; const c = 2 * Math.cos(w); let s1 = 0, s2 = 0; for (let i = a; i < b; i++) { const s = x[i] + c * s1 - s2; s2 = s1; s1 = s; } return Math.sqrt(s1 * s1 + s2 * s2 - c * s1 * s2) / ((b - a) / 2); };
const rms = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / (b - a)); };
console.log('duration s', (x.length / R).toFixed(2));
for (let t = 0; t < 6.4; t += 0.4) { const a = Math.round(t * R), b = Math.round((t + 0.4) * R); console.log(t.toFixed(1), 'rms', db(rms(a, b)).toFixed(1), 'tone523', db(goertzel(a, b, 523)).toFixed(1)); }
