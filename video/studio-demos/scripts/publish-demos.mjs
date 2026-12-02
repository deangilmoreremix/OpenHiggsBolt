// Turns the finished promos (out/<id>.mp4) into web-ready assets for the landing page:
//   public/demos/<id>.mp4  720p H.264 + AAC, faststart (plays before it finishes downloading)
//   public/demos/<id>.jpg  poster: a frame from the result shot (colourful and meaningful, unlike the dark title card)
//   src/data/studioDemoDurations.json  id -> seconds
// Usage: node scripts/publish-demos.mjs [--posters-only] [id ...]   (default: every id used by src/data/studioDemos.ts)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const repo = path.resolve(root, '../..');
const outDir = path.join(repo, 'public/demos');
const durationsFile = path.join(repo, 'src/data/studioDemoDurations.json');

const dataSrc = fs.readFileSync(path.join(repo, 'src/data/studioDemos.ts'), 'utf8');
const wanted = [...dataSrc.matchAll(/^\s+id: '([a-z-]+)', name:/gm)].map((m) => m[1]);
const args = process.argv.slice(2);
const postersOnly = args.includes('--posters-only');
const given = args.filter((a) => !a.startsWith('--'));
const ids = given.length ? given : args.includes('--tour') ? [] : wanted;

fs.mkdirSync(outDir, { recursive: true });
const durations = fs.existsSync(durationsFile) ? JSON.parse(fs.readFileSync(durationsFile, 'utf8')) : {};
const sh = (cmd, args) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] }).toString();

// The combined tour video (out/tour.mp4): same web treatment, poster from the first chapter's clips,
// and its real length goes into src/data/studioTour.json.
if (args.includes('--tour')) {
  const src = path.join(root, 'out', 'tour.mp4');
  const dst = path.join(outDir, 'tour.mp4');
  sh('ffmpeg', ['-v', 'error', '-y', '-i', src, '-vf', 'scale=1280:720:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '96k', dst]);
  sh('ffmpeg', ['-v', 'error', '-y', '-ss', '12', '-i', dst, '-frames:v', '1', '-vf', 'scale=1280:720', '-q:v', '4', path.join(outDir, 'tour.jpg')]);
  const secs = parseFloat(sh('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', dst]));
  const tourFile = path.join(repo, 'src/data/studioTour.json');
  const tour = JSON.parse(fs.readFileSync(tourFile, 'utf8'));
  tour.seconds = Math.round(secs * 10) / 10;
  fs.writeFileSync(tourFile, JSON.stringify(tour, null, 2) + '\n');
  console.log(`tour: ${(fs.statSync(dst).size / 1e6).toFixed(1)} MB, ${tour.seconds}s`);
  if (!given.length) process.exit(0);
}

for (const id of ids) {
  const src = path.join(root, 'out', `${id}.mp4`);
  if (!fs.existsSync(src)) { console.error(`skip ${id}: no render`); continue; }
  const dst = path.join(outDir, `${id}.mp4`);
  if (postersOnly && !fs.existsSync(dst)) { console.error(`skip ${id}: no published video for --posters-only`); continue; }
  if (!postersOnly) {
    sh('ffmpeg', ['-v', 'error', '-y', '-i', src, '-vf', 'scale=1280:720:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '96k', dst]);
  }
  // The promo ends with a 3.2s outro; the result shot sits just before it.
  const total = parseFloat(sh('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', dst]));
  const posterAt = Math.max(5, total - 4.6);
  sh('ffmpeg', ['-v', 'error', '-y', '-ss', posterAt.toFixed(2), '-i', dst, '-frames:v', '1', '-vf', 'scale=1280:720', '-q:v', '4', path.join(outDir, `${id}.jpg`)]);
  const secs = parseFloat(sh('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', dst]));
  durations[id] = Math.round(secs * 10) / 10;
  console.log(`${id}: ${(fs.statSync(dst).size / 1e6).toFixed(1)} MB, ${durations[id]}s`);
}
fs.writeFileSync(durationsFile, JSON.stringify(Object.fromEntries(Object.entries(durations).sort()), null, 2) + '\n');
