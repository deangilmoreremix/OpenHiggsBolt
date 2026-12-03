// Downloads each business's demo clip from the template video library and writes public/sources/<video>.mp4
// (1920x1080, 30 fps, up to 10 s from 0.4 s in) plus src/sourceFrames.json. Only logo-free clips are accepted:
// branding "none" in src/data/templateVideoLibrary.js (no logo, watermark, credit or app screen).
// Usage (from video/personalized-gallery): node scripts/fetch-sources.mjs [id ...]   Needs curl and ffmpeg.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { templateVideos } from '../../../src/data/templateVideoLibrary.js';
import businesses from '../src/businesses.json' with { type: 'json' };

const only = process.argv.slice(2);
const framesPath = 'src/sourceFrames.json';
const frames = JSON.parse(readFileSync(framesPath, 'utf8'));
mkdirSync('public/sources', { recursive: true });
mkdirSync('out/dl', { recursive: true });

for (const b of businesses) {
  if (only.length && !only.includes(b.id)) continue;
  const clip = templateVideos.find((v) => v.title === b.clip && v.orientation === 'landscape');
  if (!clip) throw new Error(`${b.id}: no landscape library clip titled "${b.clip}"`);
  if (clip.branding !== 'none') throw new Error(`${b.id}: "${b.clip}" is marked ${clip.branding}; pick a clip with branding "none"`);
  const raw = `out/dl/${b.id}.webm`;
  execFileSync('curl', ['-sSfL', '-o', raw, clip.videoSrc]);
  const duration = clip.duration ?? Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', raw]));
  const out = `public/sources/${b.video}.mp4`;
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', '0.4', '-i', raw, '-t', String(Math.min(10, duration - 0.6)), '-an',
    '-vf', 'scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30', '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', out]);
  frames[b.video] = Number(String(execFileSync('ffprobe', ['-v', 'error', '-count_packets', '-select_streams', 'v:0',
    '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', out])).trim().replace(/,$/, ''));
  rmSync(raw);
  console.log(`${b.id}: ${b.clip} (${frames[b.video]} frames)`);
}
writeFileSync(framesPath, JSON.stringify(frames, null, 2));
