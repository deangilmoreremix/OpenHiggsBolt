// Server-side loader for the studio guides: reads src/data/askKb/*.json at build
// time (Next.js static generation). Pages call this; the browser never loads it.
import fs from 'node:fs';
import path from 'node:path';
import { buildGuides, groupByCategory } from './studioGuides.core.js';
import { STUDIO_DEEP_DIVES, deepDiveForStudio } from '../data/studioDeepDives';
import { demoForStudio } from '../data/studioDemos';
import SHOTS from './shots.json';

const KB_DIR = path.join(process.cwd(), 'src', 'data', 'askKb');

// Every image this loader checks lives under public/studio-guides. Read that ONE literal directory once and look names up
// in a set. Do not call fs.existsSync(path.join(process.cwd(), 'public', <variable>)): the Next.js file tracer cannot resolve
// a variable path, so it adds ALL of public/ (about 1.4 GB) to the server bundle and Netlify rejects the function upload
// ("request body too large"). It also skips outputFileTracingExcludes for static pages, so a config exclude cannot undo it.
const GUIDE_IMAGE_DIR = path.join(process.cwd(), 'public', 'studio-guides');
let guideImages = null;
const publicImageExists = (publicPath) => {
  if (!guideImages) {
    guideImages = new Set(
      fs.readdirSync(GUIDE_IMAGE_DIR, { recursive: true }).map((f) => `/studio-guides/${String(f).split(path.sep).join('/')}`),
    );
  }
  return guideImages.has(publicPath);
};

let cache = null;

function load() {
  if (cache) return cache;
  const kb = {};
  for (const file of fs.readdirSync(KB_DIR)) {
    if (!file.endsWith('.json') || file.startsWith('_')) continue;
    kb[file.slice(0, -'.json'.length)] = JSON.parse(fs.readFileSync(path.join(KB_DIR, file), 'utf8'));
  }
  // Studio id -> the videos made for that studio: the narrated full-length how-to (public/deep-dives, the guide's tour) and the
  // short promo (public/demos, listed under "Example videos"). Both are the product's own recordings of the real app, so the
  // results shown in them are sample media.
  const DIVE_ALIAS = { 'caption-studio': 'caption', recipes: 'skills' };
  const DEMO_ALIAS = { recipes: 'skills' };
  const promo = (demo) => ({ title: `${demo.name}: quick demo`, src: demo.videoSrc, poster: demo.posterSrc, seconds: Math.round(demo.seconds), description: demo.summary });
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
    if (!dive) continue;
    // Where the poster frame is nearly empty, a better frame of the same video lives in public/studio-guides/.
    const frame = `/studio-guides/${dive.id}.jpg`;
    const image = publicImageExists(frame) ? frame : dive.posterSrc;
    // A screenshot of the studio itself (public/studio-guides/shots/<studio>.jpg) is the hero when one exists.
    const sh = SHOTS[id] || {};
    const shot = sh.hero || `/studio-guides/shots/${id}.jpg`;
    const hero = publicImageExists(shot) ? shot : image;
    const demo = demoForStudio(DEMO_ALIAS[id] || id);
    media[id] = {
      video: dive.videoSrc,
      poster: image,
      image: hero,
      featureShots: sh.features || {},
      seconds: dive.seconds,
      tagline: dive.tagline,
      videos: [...(demo ? [promo(demo)] : []), ...(CAPTION_ON.has(id) ? captionVideos() : [])],
      videosIntro: 'A short promo of the studio in use. Results shown in the recordings are sample media.',
    };
  }
  const guides = buildGuides(kb, {}, media);
  cache = { guides, groups: groupByCategory(guides) };
  return cache;
}

export const getAllGuides = () => load().guides;
export const getGuideGroups = () => load().groups;
export const getGuideBySlug = (slug) => load().guides.find((g) => g.slug === slug) || null;
