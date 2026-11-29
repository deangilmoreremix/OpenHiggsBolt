// Gathers Playwright capture output into public/studios/<id>/ for the promos.
//   node scripts/collect-captures.mjs [captureDir ...]   (default: ../../playwright/marketing-artifacts/studio-demos)
// Later dirs win, so pass a re-run folder after the main one to override a single studio.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const dirs = process.argv.slice(2).length ? process.argv.slice(2) : [path.resolve(root, '../../playwright/marketing-artifacts/studio-demos')];
// The Playwright video clock starts slightly before the runner's trace clock.
const CLOCK_OFFSET = 0.05; // measured: click at 21.98 on the trace == ~22.0 on the video

const TAGLINES = {
  image: 'From a sentence to a finished image',
  cinema: 'Cinematic frames, shot in seconds',
  'ai-influencer': 'Design a character in a few clicks',
  layers: 'Split any image into editable layers',
  video: 'Turn a prompt into motion',
  'vibe-motion': 'Motion graphics from one line',
  lipsync: 'Make any portrait speak',
  recast: 'Swap the performer, keep the performance',
  'motion-control': 'Transfer real motion to your character',
  marketing: 'Ad-ready videos from a product shot',
  clipping: 'Long video in, share-ready clips out',
  audio: 'Original music from a description',
  edit: 'Pro edits in a single step',
  apps: 'Ready-made AI apps, launch fast',
  agents: 'AI specialists for every task',
  workflows: 'Chain models into one pipeline',
  'muapi-studio': 'Every model, one workspace',
  zackd: 'Explainer videos, start to finish',
  skills: 'One-click recipes for pro results',
  storyboard: 'From brief to storyboard video',
  'motion-director': 'Direct a motion film, edit every shot',
  'media-hub': 'Download and organise any video',
  'vfx-studio': 'Cinematic effects on any photo',
  'thumbnail-studio': 'Click-worthy thumbnails in seconds',
  'design-agent': 'A design partner that creates for you',
  'brand-studio': 'Your brand, turned into campaigns',
  'go-ai-viral': 'Proven viral prompts, ready to run',
  personalization: 'One video, personalized for every client',
  'video-pages': 'Turn a video into a landing page',
  'caption-studio': 'Free captions in your style',
  'social-publishing': 'Publish everywhere from one place',
  landing: 'Everything you need to create',
  smartwarmupai: 'Warm up inboxes on autopilot',
};

const found = new Map();
for (const dir of dirs) {
  if (!fs.existsSync(dir)) continue;
  for (const d of fs.readdirSync(dir)) {
    const m = d.match(/^all\.demo-demo-(.+)-studio-demos$/);
    const sub = path.join(dir, d);
    if (!m || !fs.existsSync(path.join(sub, 'meta.json')) || !fs.existsSync(path.join(sub, 'video.webm'))) continue;
    const meta = JSON.parse(fs.readFileSync(path.join(sub, 'meta.json'), 'utf8'));
    found.set(meta.id, { sub, meta });
  }
}

const ids = [];
for (const [id, { sub, meta }] of [...found].sort()) {
  const out = path.join(root, 'public/studios', id);
  fs.mkdirSync(out, { recursive: true });
  fs.copyFileSync(path.join(sub, 'video.webm'), path.join(out, 'rec.webm'));
  fs.copyFileSync(path.join(sub, `${id}-01-open.png`), path.join(out, 'open.png'));
  fs.copyFileSync(path.join(sub, `${id}-99-result.png`), path.join(out, 'result.png'));
  const shift = (v) => Math.round((v + CLOCK_OFFSET) * 1000) / 1000;
  const steps = (meta.steps || [])
    .filter((s) => s.kind !== 'wait')
    .map((s) => ({ ...s, t: shift(s.t), tEnd: shift(s.tEnd) }));
  const out_meta = {
    id,
    name: meta.label,
    tagline: TAGLINES[id] || '',
    video: `studios/${id}/rec.webm`,
    videoSec: Math.round((meta.videoSec + CLOCK_OFFSET) * 1000) / 1000,
    startAt: shift(meta.startAt),
    open: `studios/${id}/open.png`,
    result: `studios/${id}/result.png`,
    resultBox: meta.resultBox || undefined,
    resultAt: shift(meta.resultAt),
    steps,
  };
  fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify(out_meta, null, 2));
  ids.push(id);
}
fs.writeFileSync(path.join(root, 'src/studios.json'), JSON.stringify(ids, null, 2) + '\n');
console.log(`collected ${ids.length}: ${ids.join(', ')}`);
