// The 32 reels: one logo-free demo clip each (branding "none" in src/data/templateVideoLibrary.js), personalized for a sample business. Each reel stacks a full set
// of the platform's personalization features on a timeline (see buildInput.ts); every family below rotates so the
// set covers each design in it. Footprints were checked with the DesignSheet composition: designs that draw an
// opaque full-frame card (KPI cards, step timeline, donut chart, community chat) or no business content are left out.
import type { PreviewLayoutId } from '@/shared/personalization/preview/types';
import type { ImagePresetId } from '@/shared/personalization/preview/imagePresets';
import businesses from './businesses.json';
import cutouts from './cutouts.json';
import type { ReelSpec } from './buildInput';

type Business = (typeof businesses)[number];

// All 8 image styles the app offers (IMAGE_PRESET_ORDER).
const IMAGE_PRESETS: ImagePresetId[] = [
  'rounded-floating-card', 'product-spotlight', 'cinematic-reveal', 'multi-image-collage', 'polaroid',
  'circular-portrait', 'split-screen', 'soft-masked',
];

// Opening scenes: the 12 title scenes and 12 photo scenes built from the business's own pictures, alternating.
const TITLE_SCENES = [
  'scene-typewriter', 'scene-kinetic-word-stack', 'scene-rve-cinematic-title', 'scene-gradient-text-sweep',
  'scene-shatter-reveal', 'scene-logo-intro', 'scene-kinetic-text', 'scene-rve-logo-typewriter',
  'scene-rve-text-highlight', 'scene-rve-quote-card', 'scene-fireworks-burst', 'scene-neon-sign',
];
const PHOTO_SCENES = [
  'rve-gallery-grid', 'rve-image-carousel', 'rve-ken-burns', 'rve-masonry-gallery', 'rve-polaroid-frame',
  'rve-image-zoom-reveal', 'rve-zoom-pulse', 'split-screen', 'social-reel', 'brito-promo', 'rve-photo-stack',
  'rve-credits-roll',
];

const TRANSITIONS = [
  'transition-circle-wipe', 'ink-spread-transition', 'flip-page-transition', 'slide-wipe', 'whip-pan', 'camera-shake',
  'card-flip-transition', 'rve-blinds-transition', 'rve-clock-wipe', 'rve-film-burn', 'rve-iris-transition',
  'rve-letterbox-reveal', 'rve-push-transition', 'rve-zoom-through', 'rve-card-flip', 'rve-cross-dissolve',
];

const LOGO_DESIGNS = [
  'logo-reveal', 'logo-mask-wipe', 'brito-logo-intro', 'rve-logo-fade-reveal', 'rve-logo-glitch-reveal',
  'rve-logo-scale-rotate', 'rve-logo-spin-reveal', 'rve-logo-typewriter', 'logo-bounce-drop', 'logo-split-reveal',
  'logo-blur-reveal',
];

const LOWER_THIRDS = ['lower-third', 'rve-lower-third', 'brito-lower-thirds', 'rvt-slide-in-bar'];

const HEADLINE_DESIGNS = [
  'animated-headline', 'brush-stroke-reveal', 'text-mask-reveal', 'kinetic-word-stack', 'gradient-text-sweep',
  'scramble-text', 'wave-text', 'rve-bounce-text', 'rve-text-highlight', 'rve-typewriter-subtitle', 'rve-slide-text',
  'rve-animated-text', 'chapter-title', 'rve-title-split', 'glitch-text', 'brito-kinetic-text',
];

// A headline design that stacks one word per line is tall enough to run into the captions on a long headline; these reels use a one-line one.
const HEADLINE_OVERRIDE: Record<string, string> = { 'northfield-math': 'animated-headline' };

const PROMO_DESIGNS = [
  'promo-cta', 'rve-notification-pop', 'rve-subscribe-reminder', 'rve-countdown-timer', 'rve-stat-counter',
  'rve-animated-list',
];

const EFFECTS = [
  'visual-effect', 'starfield-warp', 'rve-gradient-shift', 'rve-noise-grain', 'rve-vignette-pulse', 'loop-grid-wave',
  'rve-liquid-wave', 'rve-sound-wave', 'rve-grid-pulse', 'rve-circular-progress',
];

// Closing scenes: every fourth reel ends on one of these instead of the branded end card (they replace it).
const OUTRO_SCENES = ['scene-rve-quote-card', 'scene-logo-intro', 'scene-rve-logo-typewriter', 'scene-rve-cinematic-title', 'rve-credits-roll', 'scene-kinetic-text', 'scene-rve-text-highlight', 'rve-gallery-grid'];

// Background music (public/music, all CC0, see public/music/LICENSES.txt), picked by the kind of business.
const MUSIC_BY_ID: Record<string, string> = {};
const assign = (track: string, ids: string[]) => ids.forEach((id) => (MUSIC_BY_ID[id] = track));
assign('etirwer', ['morning-ritual-cafe', 'early-bird-coffee', 'greenroot-garden', 'bloom-room-florist', 'han-river-kitchen', 'dashside-delivery', 'easel-and-oak']);
assign('a-small-fire-will-do-calming-loop', ['stillwater-yoga', 'wanderwell-travel', 'deepblue-whale-tours', 'trailhead-outfitters', 'lagoon-kayak', 'clear-skin-clinic']);
assign('coffee-house-bump', ['rouge-boutique', 'gloss-and-glow', 'sharp-and-co-barbers', 'lash-loft', 'maya-bridal-artistry', 'berry-bliss', 'castline-talent']);
assign('another-august', ['retouch-lab', 'keystone-realty', 'brightpost-social']);
assign('jrpg-piano', ['brightsmile-dental', 'apex-motors', 'ironside-moto']);
assign('cyberpunk-moonlight-sonata', ['noir-atelier', 'lumen-perfumery', 'baseline-tennis', 'southpaw-boxing', 'frame-forward-studio', 'pitchperfect-video']);

// Industry examples
assign('another-august', ['northfield-math', 'brightpath-advisors', 'harbor-and-main', 'tabletry']);
assign('etirwer', ['flour-and-hearth', 'thrilltrail-park']);
assign('a-small-fire-will-do-calming-loop', ['skyline-stays', 'summit-air', 'cliffside-estates']);
assign('coffee-house-bump', ['lumi-lash-bar', 'lantern-pictures']);
assign('cyberpunk-moonlight-sonata', ['nightrun-garage', 'ringside-fitness']);

const LOOKS = ['warm', 'cinematic', 'vivid', 'cool', 'vintage', 'bw'];

const CAPTIONS = [
  'karaoke', 'boxed', 'brand', 'clean', 'capite-crimson-pop', 'capite-podcast-hook', 'capite-typewriter-vibe',
  'capite-classic', 'capite-luxury', 'capite-cinema-gold', 'capite-creator-pop', 'capite-warm-pastel',
  'capite-nordic-clean', 'capite-neon-cyber', 'capite-retro-glitch', 'capite-minimal', 'capite-bounce', 'capite-urban-rebel',
];

// Designs that truncate long text: such reels take the next design in the family.
const NAME_LIMIT: Record<string, number> = { 'scene-neon-sign': 13, 'scene-shatter-reveal': 20, 'logo-bounce-drop': 20, 'logo-blur-reveal': 20, 'logo-split-reveal': 20, 'brito-promo': 14 };
const HEADLINE_LIMIT: Record<string, number> = {
  'scene-gradient-text-sweep': 27, 'glitch-text': 18, 'brush-stroke-reveal': 21, 'rve-slide-text': 28, 'rve-typewriter-subtitle': 30, 'rve-popping-text': 16, 'rve-floating-bubble-text': 16,
  'rve-pulsing-text': 18, 'gradient-text-sweep': 30,
};
// scramble-text is left out: it doesn't resolve within the headline window.
const SKIP = new Set(['scramble-text']);
// Designs that break in a narrow frame (9:16, 1:1, 4:5), found with DesignSheet-<shape>: text-mask-reveal stacks wrapped words on
// top of each other, the one-word-per-line headline (kinetic-word-stack) runs into the captions, gradient-text-sweep and the big-type scenes are cut off at the sides, the neon sign runs off the bottom, brito-promo, split-screen and the credits roll cut the name or offer off with an ellipsis. Narrow
// reels swap them for a design that lays out well in every shape; the 16:9 reels keep them.
const NARROW_FALLBACK: Record<string, string> = {
  'text-mask-reveal': 'animated-headline',
  'kinetic-word-stack': 'animated-headline',
  'gradient-text-sweep': 'animated-headline',
  'scene-gradient-text-sweep': 'scene-rve-cinematic-title',
  'scene-kinetic-word-stack': 'scene-rve-cinematic-title',
  'scene-neon-sign': 'scene-rve-cinematic-title',
  'scene-shatter-reveal': 'scene-rve-cinematic-title',
  'brito-promo': 'scene-rve-cinematic-title',
  'split-screen': 'scene-rve-cinematic-title',
  'rve-credits-roll': 'scene-rve-cinematic-title',
};
export const forShape = (id: string, narrow: boolean): string => (narrow ? NARROW_FALLBACK[id] ?? id : id);
const fits = (id: string, b: Business) =>
  !SKIP.has(id) && (!NAME_LIMIT[id] || b.name.length <= NAME_LIMIT[id]) && (!HEADLINE_LIMIT[id] || b.headline.length <= HEADLINE_LIMIT[id]);
const pick = (list: string[], i: number, b: Business) => {
  for (let k = 0; k < list.length; k++) {
    const id = list[(i + k) % list.length];
    if (fits(id, b)) return id;
  }
  return list[i % list.length];
};

export const LABELS: Record<string, string> = {
  'rounded-floating-card': 'Floating card photo', 'product-spotlight': 'Product spotlight', 'cinematic-reveal': 'Cinematic photo reveal',
  'multi-image-collage': 'Photo collage', polaroid: 'Polaroid photo', 'circular-portrait': 'Circular portrait',
  'split-screen': 'Split-screen photo', 'soft-masked': 'Soft-masked photo',
  warm: 'Warm look', cinematic: 'Cinematic look', vivid: 'Vivid look', cool: 'Cool look', vintage: 'Vintage look', bw: 'Black & white look',
};

export function reelSpecs(): (ReelSpec & { clip: string })[] {
  return businesses.map((b: Business, i: number) => ({
    id: b.id,
    clip: b.clip,
    video: b.video,
    layout: b.layout as PreviewLayoutId,
    outro: i % 4 === 3 ? OUTRO_SCENES[(i - 3) / 4 % OUTRO_SCENES.length] : null,
    cutout: Object.prototype.hasOwnProperty.call(cutouts, b.id),
    niche: (b as { niche?: string }).niche ?? null,
    music: MUSIC_BY_ID[b.id] ?? (() => { throw new Error(`no music assigned to ${b.id}`); })(),
    imagePreset: IMAGE_PRESETS[i % IMAGE_PRESETS.length],
    intro: i % 2 === 0 ? pick(TITLE_SCENES, i / 2, b) : pick(PHOTO_SCENES, (i - 1) / 2, b),
    transition: pick(TRANSITIONS, i, b),
    logoDesign: pick(LOGO_DESIGNS, i, b),
    lowerThird: LOWER_THIRDS[i % LOWER_THIRDS.length],
    headlineDesign: HEADLINE_OVERRIDE[b.id] ?? pick(HEADLINE_DESIGNS, i, b),
    promoDesign: PROMO_DESIGNS[i % PROMO_DESIGNS.length],
    effect: EFFECTS[i % EFFECTS.length],
    look: LOOKS[i % LOOKS.length],
    captionPreset: CAPTIONS[i % CAPTIONS.length],
    colors: b.colors as [string, string],
    brand: {
      businessName: b.name,
      headline: b.headline,
      tagline: b.tagline,
      offer: b.offer,
      cta: b.cta,
      phone: b.phone,
      website: b.website,
      email: b.email,
      instagram: b.instagram,
      logo: `logos/${b.id}.png`,
      images: b.images,
    },
  }));
}
