// Server-side loader for the studio guides: reads src/data/askKb/*.json at build
// time (Next.js static generation). Pages call this; the browser never loads it.
import fs from 'node:fs';
import path from 'node:path';
import { buildGuides, groupByCategory } from './studioGuides.core.js';
import { STUDIO_DEEP_DIVES, deepDiveForStudio } from '../data/studioDeepDives';
import realVideos from './realVideos.json';

const KB_DIR = path.join(process.cwd(), 'src', 'data', 'askKb');

let cache = null;

function load() {
  if (cache) return cache;
  const kb = {};
  for (const file of fs.readdirSync(KB_DIR)) {
    if (!file.endsWith('.json') || file.startsWith('_')) continue;
    kb[file.slice(0, -'.json'.length)] = JSON.parse(fs.readFileSync(path.join(KB_DIR, file), 'utf8'));
  }
  // Studio id -> hero image and tagline. The hero image is a frame of the studio's recorded UI walkthrough; the walkthrough
  // video itself is NOT shown, because its results are mocked. The videos on a guide are real, already-generated clips
  // (realVideos.json), and a studio with none shows no video.
  const DIVE_ALIAS = { 'caption-studio': 'caption', recipes: 'skills' };
  const INTRO = {
    video: 'Real clips that were already generated, from the SmartVideo GO demo library. Each shows the prompt it was made from.',
    cinema: 'Cinema Studio makes still images. These are real video clips from the SmartVideo GO demo library, already generated in the same cinematic style, each with the prompt it was made from.',
    marketing: 'Real ad-style clips from the SmartVideo GO demo library, already generated. Each shows the prompt it was made from.',
    'ai-influencer': 'AI Influencer Studio makes still characters. These are real character-style video clips from the SmartVideo GO demo library, already generated, each with the prompt it was made from.',
    recast: 'The example media that ships with this studio: a character, a source performance and the result.',
    zackd: 'The finished demo that ships with this studio.',
  };
  const media = {};
  for (const id of Object.keys(kb)) {
    const dive = STUDIO_DEEP_DIVES.find((d) => d.id === DIVE_ALIAS[id]) || deepDiveForStudio(id);
    if (!dive) continue;
    // Where the poster frame is nearly empty, a better frame of the same recording lives in public/studio-guides/.
    const frame = `/studio-guides/${dive.id}.jpg`;
    const image = fs.existsSync(path.join(process.cwd(), 'public', frame)) ? frame : dive.posterSrc;
    media[id] = {
      image,
      tagline: dive.tagline,
      videos: realVideos[id] || [],
      videosIntro: INTRO[id] || '',
    };
  }
  const guides = buildGuides(kb, {}, media);
  cache = { guides, groups: groupByCategory(guides) };
  return cache;
}

export const getAllGuides = () => load().guides;
export const getGuideGroups = () => load().groups;
export const getGuideBySlug = (slug) => load().guides.find((g) => g.slug === slug) || null;
