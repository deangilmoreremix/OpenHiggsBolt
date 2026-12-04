// Checks that every sample business and industry example has everything a reel needs, and that nothing needed is missing:
// a voiceover and its length, a transcript, a logo, its photos, a source clip and its frame count, a music bed with a license entry,
// and (for cutout reels) the measured masks. Run: npm run check-assets (after fetch-sources and, for cutouts, measure-masks).
import { existsSync, readFileSync } from 'node:fs';
import businesses from '../src/businesses.json' with { type: 'json' };
import voiceSeconds from '../src/voiceSeconds.json' with { type: 'json' };
import voiceWords from '../src/voiceWords.json' with { type: 'json' };
import sourceFrames from '../src/sourceFrames.json' with { type: 'json' };
import cutouts from '../src/cutouts.json' with { type: 'json' };

const reelsTs = readFileSync('src/reels.ts', 'utf8');
const licenses = readFileSync('public/music/LICENSES.txt', 'utf8');
const problems = [];
const need = (ok, msg) => { if (!ok) problems.push(msg); };
const ids = new Set();
for (const b of businesses) {
  need(!ids.has(b.id), `${b.id}: duplicate id`);
  ids.add(b.id);
  need(existsSync(`public/voice/${b.id}.mp3`), `${b.id}: no voiceover`);
  need(voiceSeconds[b.id] > 0, `${b.id}: no voice length (run scripts/voice-seconds.py)`);
  need(voiceWords[b.id]?.length > 0, `${b.id}: no transcript (run npm run transcribe)`);
  need(existsSync(`public/biz/logos/${b.id}.png`), `${b.id}: no logo (run scripts/draw-logos.py)`);
  for (const i of b.images) need(existsSync(`public/biz/${i}.jpg`), `${b.id}: missing photo ${i}`);
  need(existsSync(`public/sources/${b.video}.mp4`), `${b.id}: no source clip ${b.video} (run scripts/fetch-sources.mjs)`);
  const frames = sourceFrames[b.video];
  need(frames >= 150, `${b.id}: source clip has ${frames} frames (part A of the reel needs about 190)`);
  need(!frames || voiceSeconds[b.id] + 0.15 <= frames / 30, `${b.id}: voiceover is longer than the clip`);
  if (b.source) need(b.niche && b.source.url && typeof b.source.start === 'number', `${b.id}: industry example needs niche and source.url/start`);
  if (b.id in cutouts) need(existsSync(`public/masks/${b.video}.json`), `${b.id}: no cutout masks (run scripts/measure-masks.cjs)`);
  const m = new RegExp(`'([a-z0-9-]+)',?[^\\]]*'${b.id}'`).exec(reelsTs.replace(/\s+/g, ' '));
  need(Boolean(m), `${b.id}: no music bed assigned in reels.ts`);
  if (m) need(licenses.includes(`${m[1]}.mp3`), `${b.id}: music ${m[1]} has no license entry`);
}
console.log(`${businesses.length} reels checked (${businesses.filter((b) => b.source).length} industry examples, ${Object.keys(cutouts).length} cutouts)`);
if (problems.length) { console.log(problems.join('\n')); process.exit(1); }
console.log('all assets present');
