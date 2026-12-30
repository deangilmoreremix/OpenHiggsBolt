// Full-length "deep dive" videos for the landing page: one per studio, a real screen session that uses every
// control while explaining it. Files live in public/deep-dives/<id>.mp4 (+ .jpg poster); lengths come from the
// generated studioDeepDiveDurations.json so they never drift from the files. Generation in these recordings is
// mocked, so results shown are sample media (the section says so).
import durations from './studioDeepDiveDurations.json';

export const DEEP_DIVE_FAMILIES = [
  'Create media',
  'Characters and performance',
  'Edit and finish',
  'Plan and brand',
  'Automate',
  'Publish and grow',
] as const;
export type DeepDiveFamily = (typeof DEEP_DIVE_FAMILIES)[number];

export type StudioDeepDive = {
  id: string;
  name: string;
  family: DeepDiveFamily;
  tagline: string;
  /** Number shown on the landing page ("Studio 7 of 33"), same order as the VSL. */
  index: number;
  href: string;
  videoSrc: string;
  posterSrc: string;
  seconds: number;
};

type Draft = Omit<StudioDeepDive, 'videoSrc' | 'posterSrc' | 'seconds'>;

const DRAFTS: readonly Draft[] = [
  { id: 'image', index: 1, name: 'Image Studio', family: 'Create media', href: '/studio/image', tagline: 'Prompts, models, ratios, batches, effects, face swap and draw-to-edit' },
  { id: 'video', index: 2, name: 'Video Studio', family: 'Create media', href: '/studio/video', tagline: 'Text to video, animate an image, start and end frames, edit and extend' },
  { id: 'audio', index: 3, name: 'Audio Studio', family: 'Create media', href: '/studio/audio', tagline: 'Music, remix, extend, mashup, sound effects and speech' },
  { id: 'cinema', index: 7, name: 'Cinema Studio', family: 'Create media', href: '/studio/cinema', tagline: 'Pick the camera, lens, focal length and aperture, then shoot' },
  { id: 'marketing', index: 8, name: 'Marketing Studio', family: 'Create media', href: '/studio/marketing', tagline: 'A product photo and a script become a video ad with an AI presenter' },
  { id: 'zackd', index: 15, name: 'Zack D Studio', family: 'Create media', href: '/studio/zackd', tagline: 'One curiosity question becomes a vertical animated explainer' },
  { id: 'thumbnail-studio', index: 16, name: 'Thumbnail Studio', family: 'Create media', href: '/studio/thumbnail-studio', tagline: 'Templates, styles and sizes built for click-through' },
  { id: 'lipsync', index: 6, name: 'Lip Sync', family: 'Characters and performance', href: '/studio/lipsync', tagline: 'Make a portrait or a video speak any audio' },
  { id: 'motion-control', index: 5, name: 'Motion Control', family: 'Characters and performance', href: '/studio/motion-control', tagline: 'Your character performs the exact moves of a reference video' },
  { id: 'recast', index: 9, name: 'Body Swap', family: 'Characters and performance', href: '/studio/recast', tagline: 'Swap a different character into any performance' },
  { id: 'ai-influencer', index: 11, name: 'AI Influencer Studio', family: 'Characters and performance', href: '/studio/ai-influencer', tagline: 'Design a character by clicking attributes, not writing prompts' },
  { id: 'vfx-studio', index: 10, name: 'VFX Studio', family: 'Characters and performance', href: '/studio/vfx-studio', tagline: 'Camera moves, effects and transformations from a single image' },
  { id: 'clipping', index: 4, name: 'AI Clipping', family: 'Edit and finish', href: '/studio/clipping', tagline: 'One long video in, short shareable clips out' },
  { id: 'layers', index: 12, name: 'Layers Studio', family: 'Edit and finish', href: '/studio/layers', tagline: 'Split a picture into layers and edit each one' },
  { id: 'edit', index: 13, name: 'Edit Studio', family: 'Edit and finish', href: '/studio/edit', tagline: 'A shelf of single-purpose editing tools' },
  { id: 'caption', index: 29, name: 'Caption Studio', family: 'Edit and finish', href: '/studio/clipping', tagline: 'Free captions, generated on your own device' },
  { id: 'media', index: 31, name: 'SmartDownloader', family: 'Edit and finish', href: '/studio/smartdownloader', tagline: 'Bring in video you have the right to use from a link' },
  { id: 'storyboard', index: 14, name: 'Storyboard', family: 'Plan and brand', href: '/studio/storyboard', tagline: 'Turn a brief into a board of frames you can edit, draw and time' },
  { id: 'motion-director', index: 23, name: 'Motion Director', family: 'Plan and brand', href: '/studio/motion-director', tagline: 'Turn a product into an editable cinematic film' },
  { id: 'brand-studio', index: 18, name: 'Brand Studio', family: 'Plan and brand', href: '/brand-studio', tagline: 'Paste a website and get a Brand DNA to build campaigns on' },
  { id: 'photo-studio', index: 17, name: 'Photo Studio', family: 'Plan and brand', href: '/brand-studio', tagline: 'Place your product in studio-grade scenes' },
  { id: 'design-agent', index: 19, name: 'Design Agent', family: 'Plan and brand', href: '/studio/design-agent', tagline: 'Chat to plan the work, then generate the assets' },
  { id: 'go-ai-viral', index: 24, name: 'GO-Viral', family: 'Plan and brand', href: '/studio/go-ai-viral', tagline: 'A feed of viral prompts you can open in a studio' },
  { id: 'workflows', index: 20, name: 'Workflows', family: 'Automate', href: '/studio/workflows', tagline: 'A whole production pipeline as one reusable recipe' },
  { id: 'agents', index: 21, name: 'Agents', family: 'Automate', href: '/studio/agents', tagline: 'Build and chat with AI specialists' },
  { id: 'skills', index: 22, name: 'Recipes', family: 'Automate', href: '/studio/skills', tagline: 'Ready-made creative starting points' },
  { id: 'muapi-studio', index: 25, name: 'GO AI Studio', family: 'Automate', href: '/studio/go-ai-studio', tagline: 'A generator for any model in the catalog' },
  { id: 'apps', index: 26, name: 'SmartVideo GO AI Apps', family: 'Automate', href: '/studio/apps', tagline: 'The reseller program and ready-made AI apps' },
  { id: 'videopages', index: 27, name: 'Video Pages', family: 'Publish and grow', href: '/studio/video-pages', tagline: 'Turn a video into a branded landing page' },
  { id: 'social', index: 28, name: 'Social Publishing', family: 'Publish and grow', href: '/studio/video', tagline: 'Write, pick a thumbnail and post from any result' },
  { id: 'outreach', index: 30, name: 'Video Outreach', family: 'Publish and grow', href: '/studio/video-outreach', tagline: 'One video, personalized per person, from your own mailbox' },
  { id: 'smartwarmupai', index: 32, name: 'SmartWarmupAI', family: 'Publish and grow', href: '/studio/smartwarmupai', tagline: 'Cold email workspace: accounts, warmup and campaigns' },
  { id: 'agentsdr', index: 33, name: 'SmartAgentSDR', family: 'Publish and grow', href: '/studio/agentsdr', tagline: 'AI sales rep: leads, outreach sequences, inbox and pipeline' },
  { id: 'microdrama', index: 34, name: 'AI Micro Drama', family: 'Create media', href: '/studio/microdrama', tagline: 'An idea or a script becomes a short drama: script, assets, storyboard, clips, voices and export' },
  { id: 'smartchat', index: 35, name: 'SmartChat', family: 'Edit and finish', href: '/studio/smartchat', tagline: 'A chat-driven video editor: media, timeline, captions, skills, versions and export' },
  { id: 'smartreports', index: 36, name: 'SmartReports', family: 'Plan and brand', href: '/studio/smartreports', tagline: 'Audit a business, find the gaps and turn the findings into reports and a proposal' },
  { id: 'personalization', index: 37, name: 'Personalization', family: 'Publish and grow', href: '/studio/lipsync', tagline: 'One video, personalized per business: find them, brand it, preview and export' },
  { id: 'smartsales', index: 38, name: 'SmartSales AI', family: 'Publish and grow', href: '/studio/smartsales', tagline: 'Practice sales calls, get coaching, and learn from scenarios and the Academy' },
];

export const STUDIO_DEEP_DIVES: readonly StudioDeepDive[] = DRAFTS.map((d) => ({
  ...d,
  videoSrc: `/deep-dives/${d.id}.mp4`,
  posterSrc: `/deep-dives/${d.id}.jpg`,
  seconds: (durations as Record<string, number>)[d.id] ?? 0,
}));

/** Landing-page demo id (src/data/studioDemos.ts) -> deep dive id, where the two lists name a studio differently. */
export const DEMO_TO_DEEP_DIVE: Readonly<Record<string, string>> = {
  'caption-studio': 'caption',
  'video-pages': 'videopages',
  'video-outreach': 'outreach',
  'social-publishing': 'social',
  'smartdownloader': 'media',
};

/**
 * Studio ids the in-app shell and the assistant use -> deep dive id, where they differ from the deep dive's own id.
 * (Studios not listed here use the same id, e.g. "image" or "cinema".)
 */
export const STUDIO_TO_DEEP_DIVE: Readonly<Record<string, string>> = {
  ...DEMO_TO_DEEP_DIVE,
  'video-outreach': 'outreach',
};

/** The deep dive for the studio the visitor is on (by shell/assistant id), or undefined when it has none. */
export const deepDiveForStudio = (studioId: string | null | undefined): StudioDeepDive | undefined => {
  if (!studioId) return undefined;
  const id = STUDIO_TO_DEEP_DIVE[studioId] ?? studioId;
  return STUDIO_DEEP_DIVES.find((d) => d.id === id);
};

/** Deep dives grouped by family, in the order the landing page lists the families. */
export const deepDivesByFamily = (
  dives: readonly StudioDeepDive[] = STUDIO_DEEP_DIVES,
): { family: DeepDiveFamily; dives: StudioDeepDive[] }[] =>
  DEEP_DIVE_FAMILIES.map((family) => ({
    family,
    dives: dives.filter((d) => d.family === family).sort((a, b) => a.index - b.index),
  })).filter((g) => g.dives.length > 0);

/**
 * Deep dives that cover a feature living inside another studio (Recipes, Video Pages, Social Publishing, Caption
 * Studio have no tab of their own), so Ask GO AI offers them as "Related videos" in the studios that host them.
 * Studio id (as the shell and the assistant use it) -> deep dive ids, in the order they are listed.
 */
export const RELATED_DEEP_DIVES: Readonly<Record<string, readonly string[]>> = {
  image: ['skills', 'videopages', 'social'],
  video: ['caption', 'videopages', 'social'],
  clipping: ['caption'],
};

/** Related deep dives for a studio, never including the studio's own video. */
export const relatedDeepDivesForStudio = (studioId: string | null | undefined): StudioDeepDive[] => {
  if (!studioId) return [];
  const own = deepDiveForStudio(studioId)?.id;
  return (RELATED_DEEP_DIVES[studioId] ?? [])
    .filter((id) => id !== own)
    .map((id) => STUDIO_DEEP_DIVES.find((d) => d.id === id))
    .filter((d): d is StudioDeepDive => !!d);
};
