// Server-side loader for the studio guides: reads src/data/askKb/*.json at build
// time (Next.js static generation). Pages call this; the browser never loads it.
import fs from 'node:fs';
import path from 'node:path';
import { buildGuides, groupByCategory } from './studioGuides.core.js';
import { STUDIO_DEEP_DIVES, deepDiveForStudio } from '../data/studioDeepDives';

const KB_DIR = path.join(process.cwd(), 'src', 'data', 'askKb');

let cache = null;

function load() {
  if (cache) return cache;
  const kb = {};
  for (const file of fs.readdirSync(KB_DIR)) {
    if (!file.endsWith('.json') || file.startsWith('_')) continue;
    kb[file.slice(0, -'.json'.length)] = JSON.parse(fs.readFileSync(path.join(KB_DIR, file), 'utf8'));
  }
  // Studio id -> deep-dive video. A few ids differ (studioDeepDives.ts maps most; these two are guide-only names).
  const DIVE_ALIAS = { 'caption-studio': 'caption', recipes: 'skills' };
  const media = {};
  for (const id of Object.keys(kb)) {
    const dive = STUDIO_DEEP_DIVES.find((d) => d.id === DIVE_ALIAS[id]) || deepDiveForStudio(id);
    if (!dive) continue;
    // Where the video's own poster frame is nearly empty, a better frame of the same video lives in public/studio-guides/.
    const frame = `/studio-guides/${dive.id}.jpg`;
    const image = fs.existsSync(path.join(process.cwd(), 'public', frame)) ? frame : dive.posterSrc;
    media[id] = { video: dive.videoSrc, poster: image, image, seconds: dive.seconds, tagline: dive.tagline };
  }
  const guides = buildGuides(kb, {}, media);
  cache = { guides, groups: groupByCategory(guides) };
  return cache;
}

export const getAllGuides = () => load().guides;
export const getGuideGroups = () => load().groups;
export const getGuideBySlug = (slug) => load().guides.find((g) => g.slug === slug) || null;
