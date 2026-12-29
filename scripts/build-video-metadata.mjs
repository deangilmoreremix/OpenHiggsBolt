#!/usr/bin/env node
/**
 * Catalog, tags and audit for the videos we made for this app.
 *
 *   node scripts/build-video-metadata.mjs           write docs/videos/video-metadata.json and AUDIT.md
 *   node scripts/build-video-metadata.mjs --embed   also write title/description/tags into each video file
 *                                                   (stream copy, no re-encode, but every file changes)
 *
 * Imported videos (GitHub repo demos) and personalization output videos are left out on purpose.
 * Needs ffmpeg and ffprobe.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

process.chdir(path.resolve(import.meta.dirname, '..'));

const read = (f) => fs.readFileSync(f, 'utf8');
const json = (f) => JSON.parse(read(f));
const tracked = execFileSync('git', ['ls-files', '*.mp4', '*.webm', '*.mov']).toString().split('\n').filter(Boolean);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const words = (id) => id.replace(/^\d+$/, '').split('-').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
const stem = (f) => path.basename(f).replace(/\.\w+$/, '');

// ── Titles and descriptions the app already has ──────────────────────────────

/** id -> fields, from the one-object-per-studio literals in the TS data files. */
function tsEntries(file) {
  const out = new Map();
  for (const block of read(file).split(/(?=\bid: ')/)) {
    const get = (k) => block.match(new RegExp(`\\b${k}: '((?:[^'\\\\]|\\\\.)*)'`))?.[1].replace(/\\'/g, "'");
    const id = get('id');
    if (id) out.set(id, { id, name: get('name'), description: get('summary') ?? get('tagline'), category: get('category') ?? get('family'), route: get('href') });
  }
  return out;
}
const demos = tsEntries('src/data/studioDemos.ts');
const dives = tsEntries('src/data/studioDeepDives.ts');

const reels = new Map(
  [...read('src/data/whiteLabel.ts').matchAll(/reel\((\d+), '([^']+)', '([^']+)'\)/g)]
    .map(([, n, name, description]) => [`reel-${n}`, { name, description }]),
);

/** A written-up recording: the heading and "What it shows" text of the .md beside it. */
function sidecar(file) {
  const md = file.replace(/\.\w+$/, '.md');
  if (!fs.existsSync(md)) return {};
  const text = read(md);
  return { name: text.match(/^# (.+)$/m)?.[1], description: text.match(/What it shows:\s*\n([\s\S]*?)(\n\s*\n|$)/)?.[1].replace(/\s+/g, ' ').trim() };
}

/** Videos with no data file behind them. */
const manual = {
  'public/demos/tour.mp4': { name: 'SmartVideo GO studio tour', description: 'A combined tour of the studios, cut from the individual walkthrough recordings.' },
  'public/demos/agentsdr-promo.mp4': { name: 'SmartAgentSDR product video', description: 'Short product film for SmartAgentSDR, built from real screens with sound effects.', route: '/demos/agentsdr/', tool: 'video-shotcraft + Remotion' },
  'public/demos/smartdownloader.mp4': { name: 'SmartDownloader walkthrough', description: 'Screen recording of SmartDownloader downloading a clip, transcribing it and separating speakers, with voice-over.' },
  'public/vsl/smartvideo-go-vsl.mp4': { name: 'SmartVideo GO sales video', description: 'The main sales video for SmartVideo GO.', tool: 'Playwright capture + edit' },
  'public/white-label/smartvideo-go-white-label.mp4': { name: 'SmartVideo GO White Label business film', description: 'Your own AI video business: the proof, the studios and tools, how you earn and what is included.', route: '/white-label' },
  'public/brand/logo-header.mp4': { name: 'Animated header logo', description: 'The animated logo shown in the landing page header.', route: '/' },
  'public/landing/hero-bg.mp4': { name: 'Landing hero background (desktop)', description: 'Background video wall behind the landing page hero.', route: '/' },
  'public/landing/hero-bg-sm.mp4': { name: 'Landing hero background (mobile)', description: 'Smaller copy of the hero background for phones.', route: '/' },
  'public/landing/hero-bg-abstract.mp4': { name: 'Landing hero background (abstract)', description: 'Abstract background variant for the landing hero.', route: '/' },
  'public/landing/hero-converge.mp4': { name: 'Landing hero converge animation', description: 'Animated hero composition, kept alongside the still now shown on the landing page.', route: '/', tool: 'Remotion (video/hero-converge)' },
  'docs/marketing/demos/smartsales.webm': { name: 'SmartSales AI demo recording', description: 'Browser recording of SmartSales AI.' },
  'docs/marketing/demos/video-pages-demo.webm': { name: 'Video Pages demo recording (stand-in data)', description: 'Create from website, quality check, interactive video and lead form, on stand-in data.' },
  'docs/marketing/demos/video-outreach-demo.webm': { name: 'Video Outreach demo recording (stand-in data)', description: 'Prospects, review, research, thumbnails and bulk run, on stand-in data.' },
  'docs/outreach/recordings/vo-host-desktop.webm': { name: 'Video Outreach host recording (desktop)', description: 'Desktop recording of the Video Outreach host window.' },
  'docs/outreach/recordings/vo-host-phone.webm': { name: 'Video Outreach host recording (phone)', description: 'Phone-width recording of the Video Outreach host window.' },
};

// ── The product feature each video belongs to ────────────────────────────────
/** Deep dive and recording ids that differ from the studio's own id. */
const SAME_STUDIO = { caption: 'caption-studio', social: 'social-publishing', videopages: 'video-pages', outreach: 'video-outreach', media: 'smartdownloader' };
const studioName = (id) => id === 'muapi-studio' ? dives.get(id)?.name : demos.get(SAME_STUDIO[id] ?? id)?.name ?? dives.get(id)?.name;
const FEATURE_OF = {
  'public/demos/tour.mp4': 'Studio tour',
  'public/demos/agentsdr-promo.mp4': demos.get('agentsdr')?.name,
  'public/landing/hero-converge.mp4': 'Landing page',
  'public/white-label/smartvideo-go-white-label.mp4': 'White Label',
};
const INTERNAL_FEATURE = [[/smartsales/, 'SmartSales AI'], [/^(vp-|video-pages)/, 'Video Pages'], [/^(vo-|outreach-|video-outreach)/, 'Video Outreach']];

/** Walkthroughs not rendered through the video-shotcraft shot template (StudioPromo.tsx). */
const NOT_STUDIO_PROMO = {
  audio: 'Screen recording of real results, Kokoro voice',
  cinema: 'Screen recording of real results, Kokoro voice',
  image: 'Screen recording of real results, Kokoro voice',
  video: 'Screen recording of real results, Kokoro voice',
  smartdownloader: 'Screen recording + ElevenLabs voice',
  smartsales: 'Playwright recording',
  'video-outreach': 'Recording from remix-new-editor',
  tour: 'Remotion (cut from the walkthroughs)',
};
const SHOTCRAFT = 'Playwright + Remotion (video-shotcraft)';

// ── Which folders are ours ───────────────────────────────────────────────────
const fromData = (map, f) => map.get(stem(f)) ?? {};
const GROUPS = [
  { dir: 'public/demos', key: 'studio-demo', feature: 'Studio walkthroughs', tool: SHOTCRAFT, route: '/demos/', meta: (f) => fromData(demos, f) },
  { dir: 'public/deep-dives', key: 'deep-dive', feature: 'Studio deep dives', tool: 'Playwright screen session + narration', route: '/', meta: (f) => fromData(dives, f) },
  { dir: 'public/vsl', key: 'sales', feature: 'Sales video', tool: 'Playwright capture + edit', route: '/' },
  { dir: 'public/white-label', key: 'white-label', feature: 'White Label page', tool: 'Not recorded in repo', route: '/white-label' },
  { dir: 'public/white-label/studio-reel', key: 'studio-reel', feature: 'White Label page', tool: 'GO AI Studio generation', route: '/white-label', meta: (f) => fromData(reels, f) },
  { dir: 'public/landing', key: 'landing', feature: 'Landing page', tool: 'Not recorded in repo', route: '/', skip: ['before-after-personalize'] },
  { dir: 'public/brand', key: 'brand', feature: 'Brand', tool: 'Not recorded in repo' },
  { dir: 'docs/marketing/demos', key: 'internal-recording', feature: 'Internal demo recordings', tool: 'Playwright', internal: true, meta: sidecar },
  { dir: 'docs/outreach/recordings', key: 'internal-recording', feature: 'Internal demo recordings', tool: 'Playwright', internal: true },
];

function probe(file) {
  const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file]).toString());
  const v = j.streams.find((s) => s.codec_type === 'video');
  const tags = Object.fromEntries(Object.entries(j.format.tags ?? {}).map(([k, val]) => [k.toLowerCase(), val]));
  return {
    durationSeconds: Math.round(Number(j.format.duration) * 10) / 10,
    width: v?.width,
    height: v?.height,
    bytes: Number(j.format.size),
    hasAudio: j.streams.some((s) => s.codec_type === 'audio'),
    embeddedTitle: Boolean(tags.title),
  };
}

/** Recordings made with Playwright whose "made with" text does not say so. */
const ALSO_PLAYWRIGHT = new Set(['audio', 'cinema', 'image', 'video', 'smartdownloader'].map((id) => `public/demos/${id}.mp4`));

/**
 * Has sound but no spoken words (checked with speech-to-text). Every other file with an audio track is
 * labelled voiceover, so add a new music-only video here.
 */
const NO_SPEECH = new Set(['public/demos/agentsdr-promo.mp4', 'public/demos/video-outreach.mp4']);

/** Every title reads "Feature – type". */
function labelFor(file, g, feature, name) {
  if (file === 'public/demos/tour.mp4') return 'SmartVideo GO – Studio tour';
  if (file === 'public/demos/agentsdr-promo.mp4') return `${feature} – Product video`;
  if (g.key === 'studio-demo') return `${feature} – Walkthrough`;
  if (g.key === 'deep-dive') return `${feature} – Deep dive`;
  if (g.internal) return `${feature} – Walkthrough: ${name.replace(new RegExp(`^${feature} `), '')}`;
  if (g.key === 'studio-reel') return `${feature} – Clip: ${name}`;
  if (g.key === 'white-label') return 'White Label – Sales film';
  if (g.key === 'sales') return 'Sales video – SmartVideo GO';
  if (g.key === 'brand') return 'Brand – Animated header logo';
  return `${feature} – ${name.replace(/^Landing /, '').replace(/^hero/, 'Hero')}`;
}

function entry(file, g) {
  const m = { ...g.meta?.(file), ...manual[file] };
  const id = stem(file);
  const name = m.name ?? words(id);
  const description = m.description || `${name}: ${g.feature.toLowerCase()} sample.`;
  const feature = FEATURE_OF[file]
    ?? (g.internal ? INTERNAL_FEATURE.find(([re]) => re.test(id))?.[1] : null)
    ?? (g.key === 'studio-demo' || g.key === 'deep-dive' ? studioName(id) : null)
    ?? (g.key === 'studio-reel' ? 'GO AI Studio' : g.feature);
  const title = labelFor(file, g, feature, name);
  const madeWith = (g.key === 'studio-demo' && NOT_STUDIO_PROMO[id]) || m.tool || g.tool;
  const tech = probe(file);
  const shape = tech.width === tech.height ? 'square' : tech.width > tech.height ? 'landscape' : 'vertical';
  // deep-dive = the long narrated videos; walkthrough = a recording of someone using the app.
  const kind = { 'public/demos/tour.mp4': 'studio-tour', 'public/demos/agentsdr-promo.mp4': 'product-video' }[file]
    ?? (g.key === 'studio-demo' || g.internal ? 'walkthrough' : g.key);
  const voiceover = tech.hasAudio && !NO_SPEECH.has(file);
  const tags = [...new Set([
    'smartvideo', slug(feature), kind,
    ...(madeWith.includes('video-shotcraft') ? ['video-shotcraft'] : []),
    ...(madeWith.includes('Playwright') || ALSO_PLAYWRIGHT.has(file) ? ['playwright'] : []),
    ...[m.category, m.group, m.groupLabel, m.source].filter(Boolean).map(slug),
    ...(voiceover ? ['voiceover'] : []),
    shape,
    ...(g.internal ? ['internal'] : []),
  ])];
  const poster = ['jpg', 'png', 'webp'].map((e) => file.replace(/\.\w+$/, `.${e}`)).find((p) => fs.existsSync(p));
  return {
    file,
    url: file.startsWith('public/') ? file.slice('public'.length) : null,
    id, title, description, tags,
    feature,
    voiceover,
    videoType: g.feature,
    route: m.route ?? g.route ?? null,
    madeWith,
    poster: poster ?? null,
    ...tech,
    // "generated" means nobody wrote this description; a person should.
    descriptionSource: m.description ? 'app' : 'generated',
  };
}

const videos = [];
for (const g of GROUPS) {
  for (const f of tracked) {
    if (path.dirname(f) === g.dir && !g.skip?.includes(stem(f))) videos.push(entry(f, g));
  }
}

if (process.argv.includes('--embed')) {
  for (const v of videos) {
    const comment = `Made with ${v.madeWith}. Tags: ${v.tags.join(', ')}`;
    const now = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_entries', 'format_tags', v.file]).toString()).format.tags ?? {};
    const lower = Object.fromEntries(Object.entries(now).map(([k, val]) => [k.toLowerCase(), val]));
    if (lower.title === v.title && lower.album === v.feature && lower.comment === comment) continue;
    const tmp = v.file.replace(/(\.\w+)$/, '.tagged$1');
    execFileSync('ffmpeg', [
      '-y', '-v', 'error', '-i', v.file, '-map', '0', '-c', 'copy', '-map_metadata', '0',
      '-metadata', `title=${v.title}`,
      '-metadata', `description=${v.description}`,
      '-metadata', `album=${v.feature}`,
      '-metadata', `genre=${v.videoType}`,
      '-metadata', `comment=${comment}`,
      ...(v.file.endsWith('.mp4') ? ['-movflags', '+faststart'] : []),
      tmp,
    ]);
    fs.renameSync(tmp, v.file);
    Object.assign(v, probe(v.file));
  }
}

fs.mkdirSync('docs/videos', { recursive: true });
fs.writeFileSync('docs/videos/video-metadata.json', JSON.stringify(videos, null, 2) + '\n');

const groups = Map.groupBy(videos, (v) => v.videoType);
const count = (list, test) => list.filter(test).length;
const mb = (list) => (list.reduce((n, v) => n + v.bytes, 0) / 1e6).toFixed(1);
const row = (name, l) => `| ${name} | ${l.length} | ${mb(l)} | ${count(l, (v) => v.descriptionSource === 'generated')} | ${count(l, (v) => !v.poster)} | ${count(l, (v) => !v.hasAudio)} | ${count(l, (v) => v.voiceover)} | ${count(l, (v) => v.embeddedTitle)} |`;
const gaps = (title, test) => `## ${title}\n\n${videos.filter(test).map((v) => `- \`${v.file}\``).join('\n') || 'None.'}\n`;

fs.writeFileSync('docs/videos/AUDIT.md', `# Video metadata audit

Built by \`node scripts/build-video-metadata.mjs\`. Full records (title, description, tags, page, tool, size) are in \`video-metadata.json\`.

| Video type | Videos | MB | Description needed | No poster | No audio track | Voiceover | Title inside file |
|---|---|---|---|---|---|---|---|
${[...groups].map(([n, l]) => row(n, l)).join('\n')}
${row('**Total**', videos)}

Tracked video files: ${tracked.length}. In scope: ${videos.length}.

## Left out

- Made in the remix-new-editor repo and copied here: \`public/landing/design-clips/\`, \`public/landing/library-clips/\`.
- Imported demos: \`public/media/\`, \`public/academy/\`, \`public/zackd/\`, \`public/motion-studio/\`, \`apps/\`, \`vendor/\`, \`docs/assets/\`.
- Personalization output: \`public/landing/personalized*/\`, \`public/landing/before-after-personalize.mp4\`, \`public/landing/style-clips/\`, \`public/landing/caption-looks/\`, \`public/landing/design-looks/\`.
- Test fixtures and evidence clips: \`docs/remotion-upgrade/\`, \`docs/motion-*/\`, \`scripts/\`, \`src/\`, \`.claude/\`, \`video/\`.

## Every video by feature

| Feature | Title | Voiceover | video-shotcraft | Playwright |
|---|---|---|---|---|
${[...videos].sort((x, y) => x.feature.localeCompare(y.feature) || x.title.localeCompare(y.title)).map((v) => `| ${v.feature} | ${v.title} | ${[v.voiceover, v.tags.includes('video-shotcraft'), v.tags.includes('playwright')].map((b) => (b ? 'yes' : '')).join(' | ')} |`).join('\n')}

${gaps('Has sound but no voiceover', (v) => v.hasAudio && !v.voiceover)}
${gaps('No written description', (v) => v.descriptionSource === 'generated')}
${gaps('No poster image', (v) => !v.poster && !v.file.startsWith('docs/'))}`);

console.log(`${videos.length} videos written to docs/videos/`);
