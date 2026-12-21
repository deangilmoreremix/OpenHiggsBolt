// Server-side loader for the studio guides: reads src/data/askKb/*.json at build
// time (Next.js static generation). Pages call this; the browser never loads it.
import fs from 'node:fs';
import path from 'node:path';
import { buildGuides, groupByCategory } from './studioGuides.core.js';
import { STUDIO_DEEP_DIVES, deepDiveForStudio } from '../data/studioDeepDives';
import { demoForStudio } from '../data/studioDemos';
import SHOTS from './shots.json';
import GUIDE_IMAGE_PATHS from './publicImages.json';

const KB_DIR = path.join(process.cwd(), 'src', 'data', 'askKb');

// Which images exist under public/studio-guides, from a committed list (scripts/gen-studio-guide-images.mjs; a test keeps it in sync).
// Do NOT check public/ with fs here (for example fs.existsSync(path.join(process.cwd(), 'public', x))): the Next.js file tracer
// then copies those files, or ALL of public/ (about 1.4 GB) for a variable path, into the Netlify server handler, and Netlify
// rejects the upload ("request body too large"). It also ignores outputFileTracingExcludes for static pages.
const GUIDE_IMAGES = new Set(GUIDE_IMAGE_PATHS);
const publicImageExists = (publicPath) => GUIDE_IMAGES.has(publicPath);

let cache = null;

function load() {
  if (cache) return cache;
  const kb = {};
  for (const file of fs.readdirSync(KB_DIR)) {
    if (!file.endsWith('.json') || file.startsWith('_')) continue;
    kb[file.slice(0, -'.json'.length)] = JSON.parse(fs.readFileSync(path.join(KB_DIR, file), 'utf8'));
  }
  // Studio id -> the videos made for that studio: the narrated full-length how-to (public/deep-dives, the guide's tour) and the
  // short promo (public/demos, the guide's "Promo video" section). Both are the product's own recordings of the real app, so the
  // results shown in them are sample media.
  const DIVE_ALIAS = { 'caption-studio': 'caption', recipes: 'skills' };
  const DEMO_ALIAS = { recipes: 'skills' };
  const promo = (demo, name = demo.name) => ({ title: `${name}: quick demo`, src: demo.videoSrc, poster: demo.posterSrc, seconds: Math.round(demo.seconds), description: demo.summary });
  // Caption Studio has no screen of its own (it opens from a clip), so its videos live on the AI Clipping guide.
  const CAPTION_ON = new Set(['clipping']);
  const captionVideos = () => {
    const dive = STUDIO_DEEP_DIVES.find((d) => d.id === 'caption');
    const demo = demoForStudio('caption-studio');
    return [
      ...(demo ? [promo(demo)] : []),
      ...(dive ? [{ title: `${dive.name}: full how-to`, src: dive.videoSrc, poster: dive.posterSrc, seconds: Math.round(dive.seconds), description: dive.tagline }] : []),
    ];
  };
  const media = {};
  for (const id of Object.keys(kb)) {
    const dive = STUDIO_DEEP_DIVES.find((d) => d.id === DIVE_ALIAS[id]) || deepDiveForStudio(id);
    const demo = demoForStudio(DEMO_ALIAS[id] || id);
    // A studio with a short demo but no narrated how-to yet (SmartSales AI) still gets its promo and a hero image from the demo's poster.
    if (!dive && !demo) continue;
    // Where the poster frame is nearly empty, a better frame of the same video lives in public/studio-guides/.
    const frame = dive ? `/studio-guides/${dive.id}.jpg` : '';
    const image = dive ? (publicImageExists(frame) ? frame : dive.posterSrc) : demo.posterSrc;
    // A screenshot of the studio itself (public/studio-guides/shots/<studio>.jpg) is the hero when one exists.
    const sh = SHOTS[id] || {};
    const shot = sh.hero || `/studio-guides/shots/${id}.jpg`;
    const hero = publicImageExists(shot) ? shot : image;
    media[id] = {
      video: dive ? dive.videoSrc : '',
      poster: image,
      image: hero,
      featureShots: sh.features || {},
      seconds: dive ? dive.seconds : 0,
      tagline: dive ? dive.tagline : kb[id].shortDescription || '',
      promo: demo ? { name: kb[id].name || id, src: demo.videoSrc, poster: demo.posterSrc, seconds: Math.round(demo.seconds) } : null,
      videos: CAPTION_ON.has(id) ? captionVideos() : [],
      videosIntro: 'Screen recordings of this studio in use. Results shown in the recordings are sample media.',
    };
  }
  const guides = buildGuides(kb, {}, media);
  cache = { guides, groups: groupByCategory(guides) };
  return cache;
}

export const getAllGuides = () => load().guides;
export const getGuideGroups = () => load().groups;
export const getGuideBySlug = (slug) => load().guides.find((g) => g.slug === slug) || null;
