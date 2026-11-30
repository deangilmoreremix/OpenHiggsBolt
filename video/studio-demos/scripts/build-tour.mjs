// Builds the inputs for the "tour" composition: one short highlight per studio, in landing-page order.
//   node scripts/build-tour.mjs
// Reads src/data/studioDemos.ts (order, names, categories), trims the click-to-result moment out of each
// finished promo (out/<id>.mp4) into public/tour/<id>.mp4 (muted, 1080p), and writes public/tour/tour.json
// with the frame timeline and the chapter start times used by the landing page.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const repo = path.resolve(root, '../..');
const FPS = 30;
const INTRO = 120, CHAPTER = 66, CLIP = 132, OUTRO = 120;
const OUTRO_S = 3.2, RESULT_S = 4.0, SEG_S = CLIP / FPS; // each highlight = 4.4s

const src = fs.readFileSync(path.join(repo, 'src/data/studioDemos.ts'), 'utf8');
const entries = [...src.matchAll(/id: '([a-z-]+)', name: '([^']+)', category: '([^']+)',[^\n]*\n\s+tagline: '([^']+)'/g)]
  .map((m) => ({ id: m[1], name: m[2], category: m[3], tagline: m[4] }));
if (entries.length < 20) throw new Error(`parsed only ${entries.length} studios from studioDemos.ts`);
const categories = [...new Set(entries.map((e) => e.category))];

const probe = (f) => parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());
fs.mkdirSync(path.join(root, 'public/tour'), { recursive: true });

const items = [{ kind: 'intro', from: 0, dur: INTRO }];
const chapters = [];
let at = INTRO;
categories.forEach((cat, ci) => {
  const group = entries.filter((e) => e.category === cat);
  chapters.push({ title: cat, count: group.length, startSec: Math.round((at / FPS) * 10) / 10 });
  items.push({ kind: 'chapter', from: at, dur: CHAPTER, index: ci + 1, title: cat, names: group.map((g) => g.name) });
  at += CHAPTER;
  for (const e of group) {
    const promo = path.join(root, 'out', `${e.id}.mp4`);
    const dur = probe(promo);
    const start = Math.max(5.6, dur - OUTRO_S - RESULT_S - 3.2); // from the click to just after the result lands
    const dst = path.join(root, 'public/tour', `${e.id}.mp4`);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', start.toFixed(2), '-t', SEG_S.toFixed(2), '-i', promo, '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', dst]);
    items.push({ kind: 'clip', from: at, dur: CLIP, id: e.id, name: e.name, tagline: e.tagline, category: cat, number: items.filter((i) => i.kind === 'clip').length + 1, of: entries.length });
    at += CLIP;
  }
});
items.push({ kind: 'outro', from: at, dur: OUTRO });
at += OUTRO;

fs.writeFileSync(path.join(root, 'public/tour/tour.json'), JSON.stringify({ fps: FPS, total: at, studios: entries.length, items, chapters }, null, 2));
fs.writeFileSync(path.join(repo, 'src/data/studioTour.json'), JSON.stringify({ seconds: Math.round((at / FPS) * 10) / 10, studios: entries.length, chapters }, null, 2) + '\n');
console.log(`tour: ${entries.length} studios, ${at} frames, ${(at / FPS).toFixed(1)}s`);
console.log(chapters.map((c) => `${c.title} @ ${c.startSec}s`).join(' | '));
