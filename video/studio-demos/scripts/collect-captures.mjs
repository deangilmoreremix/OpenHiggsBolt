// Gathers Playwright capture output into public/studios/<id>/ for the promos.
//   node scripts/collect-captures.mjs [--merge] [captureDir ...]   (default: ../../playwright/marketing-artifacts/studio-demos)
// Later dirs win, so pass a re-run folder after the main one to override a single studio.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const argv = process.argv.slice(2);
const merge = argv.includes('--merge'); // keep studios already in src/studios.json that are not in these dirs
const dirArgs = argv.filter((a) => !a.startsWith('--'));
const dirs = dirArgs.length ? dirArgs : [path.resolve(root, '../../playwright/marketing-artifacts/studio-demos')];
// The Playwright video clock starts slightly before the runner's trace clock.
const CLOCK_OFFSET = 0.05; // measured: click at 21.98 on the trace == ~22.0 on the video

const TAGLINES = {
  agentsdr: 'An AI sales rep for your pipeline',
  microdrama: 'One story idea, one short drama',
  smartchat: 'Describe the edit, then fine-tune it',
  smartreports: 'Local business audits you can export',
  image: 'From a sentence to a finished image',
  cinema: 'Cinematic frames, shot in seconds',
  'ai-influencer': 'Design a character in a few clicks',
  layers: 'Split any image into editable layers',
  video: 'Turn a prompt into motion',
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
  'smartdownloader': 'Download and organise any video',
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

// Surfaces whose route opens another studio: use a frame from inside the surface as the open card.
const OPEN_STILL = {
  personalization: 'personalization-06-found.png',
  'social-publishing': 'social-publishing-41-dest.png',
  'video-pages': 'video-pages-05-editor.png',
  'caption-studio': 'caption-studio-03-type.png',
};
// Studios whose flow is browsing/managing, not "describe → generate": one intro caption + a fitting result caption.
const BROWSE = {
  agents: ['Browse ready-made AI agents', 'Pick an agent and get to work'],
  apps: ['Search ready-made AI apps', 'Find the right app in seconds'],
  'go-ai-viral': ['Find a proven viral prompt', 'Copy it or open it in any studio'],
  landing: ['A quick tour of the platform', 'Everything you need to create'],
  smartwarmupai: ['Monitor every campaign', 'Your whole inbox warm-up at a glance'],
  'smartdownloader': ['Paste a link, get the video', 'Saved straight to your library'],
  'motion-director': ['Direct a film, shot by shot', 'Edit every shot in the workbench'],
  'video-pages': ['Turn a video into a landing page', 'Published and ready to share'],
  personalization: ['Personalize for any client', 'Branded to the business, in minutes'],
  'social-publishing': ['Publish from one place', 'Posted to your channel'],
  'caption-studio': ['Add captions on your device', 'Styled captions, ready to render'],
  'brand-studio': ['Turn your brand into campaigns', 'On-brand assets, generated'],
  skills: ['Run a ready-made recipe', 'Every step done for you'],
  workflows: ['Chain models into one pipeline', 'The whole workflow, completed'],
  storyboard: ['Plan your scenes first', 'Brief to storyboard'],
  zackd: ['Explainer videos, end to end', 'Script, scenes and clips in one place'],
};

const lumaOf = async (file) => {
  const { execFileSync } = await import('node:child_process');
  // mean luma 0-255 of one frame via ffmpeg's signalstats-free path: scale to 1x1 and read the gray byte
  const out = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-frames:v', '1', '-vf', 'scale=1:1,format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 20 });
  return out[0] ?? 0;
};
const frameAt = async (video, t, outPng) => {
  const { execFileSync } = await import('node:child_process');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(t), '-i', video, '-frames:v', '1', outPng]);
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

if (!found.size) { console.error(`no captures found in: ${dirs.join(', ')}; leaving src/studios.json untouched`); process.exit(1); }
const ids = [];
for (const [id, { sub, meta }] of [...found].sort()) {
  const out = path.join(root, 'public/studios', id);
  fs.mkdirSync(out, { recursive: true });
  fs.copyFileSync(path.join(sub, 'video.webm'), path.join(out, 'rec.webm'));
  const openSrc = OPEN_STILL[id] && fs.existsSync(path.join(sub, OPEN_STILL[id])) ? OPEN_STILL[id] : `${id}-01-open.png`;
  fs.copyFileSync(path.join(sub, openSrc), path.join(out, 'open.png'));
  fs.copyFileSync(path.join(sub, `${id}-99-result.png`), path.join(out, 'result.png'));
  const shift = (v) => Math.round((v + CLOCK_OFFSET) * 1000) / 1000;
  const steps = (meta.steps || [])
    .filter((s) => s.kind !== 'wait')
    .map((s) => ({ ...s, t: shift(s.t), tEnd: shift(s.tEnd) }));
  // Start the action on the first frame with real content (some pages paint late and open on black),
  // and never use a near-empty screenshot as the open card.
  let startAt = shift(meta.startAt);
  const tmp = path.join(out, '_probe.png');
  for (let k = 0; k < 24; k++) {
    const t = startAt + k * 0.25;
    if (t > meta.videoSec) break;
    await frameAt(path.join(out, 'rec.webm'), t, tmp);
    if ((await lumaOf(tmp)) > 3) { startAt = Math.round((t + 0.15) * 1000) / 1000; break; }
  }
  // never trim past the first user action: keep >=1.2s of lead-in before it
  const firstT = steps.length ? Math.min(...steps.map((x) => x.t)) : null;
  if (firstT != null) startAt = Math.min(startAt, Math.max(shift(meta.startAt), firstT - 1.2));
  if ((await lumaOf(path.join(out, 'open.png'))) < 12 && !OPEN_STILL[id]) {
    await frameAt(path.join(out, 'rec.webm'), startAt + 0.5, path.join(out, 'open.png'));
  }
  fs.rmSync(tmp, { force: true });
  const out_meta = {
    id,
    name: meta.label,
    tagline: TAGLINES[id] || '',
    video: `studios/${id}/rec.webm`,
    videoSec: Math.round((meta.videoSec + CLOCK_OFFSET) * 1000) / 1000,
    startAt,
    captionMode: BROWSE[id] ? 'intro' : 'steps',
    intro: BROWSE[id]?.[0],
    resultCaption: BROWSE[id]?.[1] ?? 'Your result, ready in seconds',
    open: `studios/${id}/open.png`,
    result: `studios/${id}/result.png`,
    resultBox: meta.resultBox || undefined,
    resultAt: shift(meta.resultAt),
    steps,
  };
  fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify(out_meta, null, 2));
  ids.push(id);
}
const listFile = path.join(root, 'src/studios.json');
if (merge && fs.existsSync(listFile)) {
  const prev = JSON.parse(fs.readFileSync(listFile, 'utf8'));
  ids.splice(0, ids.length, ...prev, ...ids.filter((i) => !prev.includes(i)));
}
fs.writeFileSync(listFile, JSON.stringify(ids, null, 2) + '\n');
console.log(`collected ${ids.length}: ${ids.join(', ')}`);
