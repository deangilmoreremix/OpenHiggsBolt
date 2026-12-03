import { dedupeAcrossSections, isLogoClip, withoutLogoClips } from './landingBranding';
import { getDemosForNiche } from './nicheDemos';
import { NICHE_CONTENT } from './nicheContent';
import { INTERACTIVE_DEMO, MINIMAX_H3_DEMOS } from './minimaxH3Demos';
import { HERO_DEMO_PF, PROMPTFEED_DEMOS } from './promptFeedDemos';
import { HERO_DEMO_SP } from './seedancePromptsDemos';
import { SEEDANCE_25_DEMOS } from './seedance25Demos';
import { SEEDANCE_1_DEMOS } from './seedance1Demos';
import { type VideoDemo } from './types';

/** "Made with SmartVideo" reel (exempt from logo filtering: it shows AI logo removal). */
export const DEFAULT_REEL_SLUGS = [
  'luxury-perfume-commercial',
  'luxury-skincare-storyboard-commercial',
  'yellow-sunglasses-in-a-black-studio',
  'strawberry-drink-transformation-commercial',
  'emerald-bio-serum-product-film',
  'black-and-gold-perfume-commercial',
];

/** UGC showcase concepts (exempt from logo filtering). */
export const DEFAULT_UGC = [
  { slug: 'ramen-bowl-ugc-taste-test', badge: 'Restaurant' },
  { slug: 'gourmet-burger-ugc-taste-test', badge: 'Local Business' },
  { slug: 'blackberry-vanilla-soda-ugc-vlog', badge: 'Beverage' },
  { slug: 'morning-lip-oil-ugc-testimonial', badge: 'Beauty' },
];

const bySlug = (slug: string) => MINIMAX_H3_DEMOS.find((d) => d.slug === slug);

// Clips already on screen above the niche rows. The UGC and "Made with" sections are
// exempt from logo filtering (they show AI logo removal), but still count as "shown".
const ABOVE_THE_FOLD_CLIPS = [
  INTERACTIVE_DEMO,
  ...DEFAULT_REEL_SLUGS.map(bySlug),
  ...DEFAULT_UGC.map((u) => bySlug(u.slug)),
  HERO_DEMO_SP,
].filter((d): d is VideoDemo => Boolean(d));

const HERO_DEMO_PF_CLEAN =
  HERO_DEMO_PF && !isLogoClip(HERO_DEMO_PF) ? HERO_DEMO_PF : withoutLogoClips(PROMPTFEED_DEMOS)[0];

/**
 * Every landing gallery, logo-filtered and then de-duplicated in page order: a clip (or any
 * visually identical copy of it) appears once, in the first section that shows it.
 */
export const buildLandingSections = () => {
  const sections = dedupeAcrossSections(
    [
      ...NICHE_CONTENT.map((n) => withoutLogoClips(getDemosForNiche(n.id))),
      withoutLogoClips(SEEDANCE_25_DEMOS),
      withoutLogoClips(SEEDANCE_1_DEMOS),
      withoutLogoClips(PROMPTFEED_DEMOS),
      withoutLogoClips([...MINIMAX_H3_DEMOS, ...SEEDANCE_25_DEMOS, ...SEEDANCE_1_DEMOS, ...PROMPTFEED_DEMOS]),
    ],
    [...ABOVE_THE_FOLD_CLIPS, ...(HERO_DEMO_PF_CLEAN ? [HERO_DEMO_PF_CLEAN] : [])],
  );
  const nicheCount = NICHE_CONTENT.length;
  const [seedance25, seedance1, promptFeed, all] = sections.slice(nicheCount);
  return {
    niches: new Map(NICHE_CONTENT.map((n, i) => [n.id, sections[i]] as const)),
    seedance25,
    seedance1,
    promptFeed,
    all,
  };
};

/** The "All demos" gallery is only worth showing when enough clips remain. */
export const MIN_ALL_DEMOS = 6;

