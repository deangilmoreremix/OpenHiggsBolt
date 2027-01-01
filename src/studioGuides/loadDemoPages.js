// Server-side loader for the studio demo pages: pairs each demo with its studio guide.
import { STUDIO_DEMOS, STUDIO_DEMO_CATEGORIES } from '../data/studioDemos';
import { DEMO_TO_DEEP_DIVE, STUDIO_DEEP_DIVES } from '../data/studioDeepDives';
import agentsdrVideos from '../data/agentsdrFeatureVideos.json';
import { getAllGuides } from './loadGuides.js';
import { GUIDE_ID_FOR_DEMO, buildDemoPage, groupDemos } from './demoPages.js';

export const getAllDemos = () => [...STUDIO_DEMOS];
export const getDemoGroups = () => groupDemos(STUDIO_DEMOS, [...STUDIO_DEMO_CATEGORIES]);

const guideFor = (demo) => {
  const id = GUIDE_ID_FOR_DEMO[demo.id] || demo.id;
  return getAllGuides().find((g) => g.studioId === id);
};

/** The full deep-dive video for a demo's studio (same files as the landing page's Deep dives), or null. */
const deepDiveFor = (demo) => STUDIO_DEEP_DIVES.find((v) => v.id === (DEMO_TO_DEEP_DIVE[demo.id] ?? demo.id)) || null;

/** A second, cinematic promo some demo pages show under the walkthrough (video/agentsdr-shotcraft). */
const PROMOS = { agentsdr: { videoSrc: '/demos/agentsdr-promo.mp4', posterSrc: '/demos/agentsdr-promo.jpg', seconds: 36 } };

/** One short video per feature of a studio (video/agentsdr-features). */
const FEATURE_VIDEOS = { agentsdr: agentsdrVideos.map((f) => ({ name: f.name, what: f.what, videoSrc: `/feature-videos/agentsdr/${f.id}.mp4`, posterSrc: `/feature-videos/agentsdr/${f.id}.jpg` })) };

export const getDemoPage = (id) => {
  const demo = STUDIO_DEMOS.find((d) => d.id === id);
  return demo ? { ...buildDemoPage(demo, guideFor(demo), STUDIO_DEMOS), deepDive: deepDiveFor(demo), promo: PROMOS[demo.id] || null, featureVideos: FEATURE_VIDEOS[demo.id] || [] } : null;
};
