// Builds the few derived files the studio demos need so every mocked result matches its prompt,
// using only media already in the repo. Output goes to playwright/demo-media/ (gitignored, reproducible):
//   node e2e/marketing-demos/scripts/prepare-demo-media.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const repo = path.resolve(import.meta.dirname, '../../..');
const pub = (p) => path.join(repo, 'public', p);
const out = path.join(repo, 'playwright/demo-media');
fs.mkdirSync(out, { recursive: true });
const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: ['ignore', 'ignore', 'inherit'] });

const make = (name, fn) => {
  const dst = path.join(out, name);
  if (fs.existsSync(dst) && fs.statSync(dst).size > 0) return console.log(`have ${name}`);
  fn(dst);
  console.log(`made ${name} (${(fs.statSync(dst).size / 1e6).toFixed(2)} MB)`);
};

// vfx-studio: the kaiju video is 4K / 25 MB, so serve a 720p copy.
make('kaiju-720.mp4', (d) => ff('-i', pub('media/promptfeed/videos/3185_colossal-kaiju-vs-fighter-jet-in-coastal-city.mp4'), '-vf', 'scale=1280:-2', '-c:v', 'libx264', '-crf', '24', '-preset', 'medium', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', d));

// edit (Image Upscale): a deliberately low-resolution copy of the perfume photo goes in; the original comes out.
make('perfume-lowres.jpg', (d) => ff('-i', pub('academy/07-ai-product-photography/templates/examples/perfume-bottle-studio.jpg'), '-vf', 'scale=344:-1,scale=1376:-1:flags=bicubic,noise=alls=10:allf=t', '-q:v', '5', d));

// lipsync: the speech track of the avatar clip that matches the portrait (emma-master.jpg -> emma-clip.mp4).
make('emma-speech.mp3', (d) => ff('-i', pub('academy/05-ai-avatars-and-influencers/templates/examples/emma-clip.mp4'), '-vn', '-c:a', 'libmp3lame', '-b:a', '128k', d));

// clipping: three real clips cut from the long source video, so the results truly come from it.
const LONG = pub('media/seedance-25/videos/video-3f856d6f703053cd.webm');
[[8, 6], [34, 6], [62, 6]].forEach(([start, len], i) =>
  make(`clip-${i + 1}.mp4`, (d) => ff('-ss', String(start), '-t', String(len), '-i', LONG, '-vf', 'scale=720:-2', '-c:v', 'libx264', '-crf', '24', '-preset', 'medium', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', d)),
);

// marketing: the product image is a frame of the serum film the ad "result" will be.
make('serum-product.jpg', (d) => ff('-ss', '1.0', '-i', pub('media/minimax-h3/videos/emerald-bio-serum-product-film.webm'), '-frames:v', '1', '-q:v', '3', d));
