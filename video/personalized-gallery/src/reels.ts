// The 32 reels: one landing-page demo clip each, personalized for a sample business. Features rotate through
// curated lists so every reel shows 6–7 of them and the set covers every image style, look, scene and more.
import type { ImagePresetId } from '@/shared/personalization/preview/imagePresets';
import type { PreviewLayoutId } from '@/shared/personalization/preview/types';
import businesses from './businesses.json';
import type { ReelSpec } from './buildInput';

type Business = (typeof businesses)[number];

// All 8 image styles the app offers (IMAGE_PRESET_ORDER).
const IMAGE_PRESETS: ImagePresetId[] = [
  'rounded-floating-card', 'product-spotlight', 'cinematic-reveal', 'multi-image-collage', 'polaroid',
  'circular-portrait', 'split-screen', 'soft-masked',
];

// Stacked designs, drawn on top of the layout's own layers. Effects that draw their own headline or offer
// (particle burst, spotlight, fireworks, falling snow) are left out: they would repeat the layout's text.
const OVERLAYS = [
  'rve-notification-pop', 'rve-countdown-timer', 'visual-effect', 'starfield-warp', 'rve-circular-progress',
  'rve-subscribe-reminder', 'rve-matrix-rain', 'rve-stat-counter', 'pixel-mosaic-transition', 'rve-gradient-shift',
  'rve-vignette-pulse', 'rve-noise-grain', 'loop-grid-wave', 'rve-liquid-wave', 'rve-sound-wave', 'rve-grid-pulse',
];

// Full-frame opening scenes (all 12 the app ships).
const INTROS = [
  'scene-typewriter', 'scene-kinetic-word-stack', 'scene-neon-sign', 'scene-gradient-text-sweep', 'scene-shatter-reveal',
  'scene-rve-cinematic-title', 'scene-logo-intro', 'scene-kinetic-text', 'scene-rve-logo-typewriter',
  'scene-rve-text-highlight', 'scene-rve-quote-card', 'scene-fireworks-burst',
];

// Every fourth reel closes on a full-frame scene instead of the branded end card.
const OUTROS = ['scene-fireworks-burst', 'scene-logo-intro', 'scene-rve-quote-card', 'scene-neon-sign', 'scene-shatter-reveal', 'scene-rve-cinematic-title', 'scene-gradient-text-sweep', 'scene-kinetic-text'];

// Title scenes that truncate a long business name or headline: such reels take the next opening scene instead.
const NAME_LIMIT: Record<string, number> = { 'scene-neon-sign': 13, 'scene-shatter-reveal': 20 };
const HEADLINE_LIMIT: Record<string, number> = { 'scene-gradient-text-sweep': 27 };
const fits = (s: string, name: string, headline: string) =>
  (!NAME_LIMIT[s] || name.length <= NAME_LIMIT[s]) && (!HEADLINE_LIMIT[s] || headline.length <= HEADLINE_LIMIT[s]);
const pickIntro = (i: number, name: string, headline: string) => {
  for (let k = 0; k < INTROS.length; k++) {
    const s = INTROS[(i + k) % INTROS.length];
    if (fits(s, name, headline)) return s;
  }
  return INTROS[i % INTROS.length];
};

// A closing scene never repeats the reel's opening scene.
const pickOutro = (i: number) => {
  const base = Math.floor(i / 4);
  const intro = pickIntro(i, businesses[i].name, businesses[i].headline);
  for (let k = 0; k < OUTROS.length; k++) {
    const o = OUTROS[(base + k) % OUTROS.length];
    if (o !== intro) return o;
  }
  return OUTROS[0];
};

const LOOKS = ['warm', 'cinematic', 'vivid', 'cool', 'vintage', 'bw'];

const CAPTIONS = [
  'karaoke', 'boxed', 'brand', 'clean', 'capite-crimson-pop', 'capite-podcast-hook', 'capite-typewriter-vibe',
  'capite-classic', 'capite-luxury', 'capite-cinema-gold', 'capite-creator-pop', 'capite-warm-pastel',
  'capite-nordic-clean', 'capite-neon-cyber', 'capite-retro-glitch', 'capite-minimal', 'capite-bounce', 'capite-urban-rebel',
];

export const LABELS: Record<string, string> = {
  'rounded-floating-card': 'Floating card photo', 'product-spotlight': 'Product spotlight', 'cinematic-reveal': 'Cinematic photo reveal',
  'multi-image-collage': 'Photo collage', polaroid: 'Polaroid photo', 'circular-portrait': 'Circular portrait',
  'split-screen': 'Split-screen photo', 'soft-masked': 'Soft-masked photo',
  'business-introduction': 'Business intro layout', 'product-showcase': 'Product showcase layout',
  'service-promotion': 'Service promo layout', 'special-offer': 'Special offer layout', 'branded-ending': 'Branded ending layout',
  warm: 'Warm look', cinematic: 'Cinematic look', vivid: 'Vivid look', cool: 'Cool look', vintage: 'Vintage look', bw: 'Black & white look',
};

export function reelSpecs(): (ReelSpec & { source: string })[] {
  return businesses.map((b: Business, i: number) => ({
    id: b.id,
    source: b.source,
    video: b.video,
    layout: b.layout as PreviewLayoutId,
    imagePreset: IMAGE_PRESETS[i % IMAGE_PRESETS.length],
    overlayDesign: OVERLAYS[i % OVERLAYS.length],
    introScene: pickIntro(i, b.name, b.headline),
    outroScene: i % 4 === 3 ? pickOutro(i) : undefined,
    look: LOOKS[i % LOOKS.length],
    captionPreset: CAPTIONS[i % CAPTIONS.length],
    captionScript: `${b.headline}. ${b.offer} at ${b.name}.`,
    colors: b.colors as [string, string],
    brand: {
      businessName: b.name,
      headline: b.headline,
      tagline: b.tagline,
      offer: b.offer,
      cta: b.cta,
      phone: b.phone,
      website: b.website,
      logo: `logos/${b.id}.png`,
      images: b.images,
    },
  }));
}
