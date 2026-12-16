// Builds PreviewInputProps with the app's own helpers: brand, designs (opening scene, transition, logo animation,
// lower third, animated headline, promo/CTA, background effect), the business photo in an image style, a colour
// look, captions and the branded end card. Designs take turns on a timeline (fractions of the video) so they
// never sit on top of each other; the footprints were measured with the DesignSheet composition.
import { staticFile } from 'remotion';
import type { PersonalizationPreviewSettings, PreviewAspectRatio, PreviewInputProps, PreviewLayer, PreviewLayoutId } from '@/shared/personalization/preview/types';
import {
  addDesignTemplate,
  applyDesignTemplate,
  createDefaultPreviewSettings,
  createLayer,
} from '@/shared/personalization/preview/presets';
import { endCardExtraLine } from '@/shared/personalization/preview/ctaSuggestions';
import { forShape } from './reels';
import { DEFAULT_CUTOUT } from '@/shared/personalization/preview/cutout/cutoutSettings';
import { presetStyle, type ImagePresetId } from '@/shared/personalization/preview/imagePresets';
import { applyLookPreset } from '@/shared/personalization/preview/effects';
import { captionPreset } from '@/shared/personalization/preview/captions';
import sourceFrames from './sourceFrames.json';
import voiceSeconds from './voiceSeconds.json';
import voiceWords from './voiceWords.json';
import { cuesFromVoiceover, type TimedWord } from './captionTiming';
import { newAudioTrack } from '@/shared/personalization/preview/audioMix';

export const FPS = 30;

/** The four video shapes the modal exports. `16x9` is the landing page's default. */
export type ShapeId = '16x9' | '9x16' | '1x1' | '4x5';
/** A darker shade of a #rrggbb colour (0 = unchanged, 1 = black). */
const darken = (hex: string, amount: number): string => {
  const n = parseInt(hex.replace('#', ''), 16);
  const c = (shift: number) => Math.round(((n >> shift) & 255) * (1 - amount)).toString(16).padStart(2, '0');
  return `#${c(16)}${c(8)}${c(0)}`;
};
export const SHAPE_IDS: ShapeId[] = ['16x9', '9x16', '1x1', '4x5'];
type Geometry = { x: number; y: number; scale: number };
export const SHAPES: Record<ShapeId, { aspect: PreviewAspectRatio; width: number; height: number; label: string; logo: Geometry; photo: [Geometry, Geometry]; captionY: number }> = {
  '16x9': { aspect: '16:9', width: 1920, height: 1080, label: '16:9', logo: { x: 0.08, y: 0.08, scale: 0.13 }, photo: [{ x: 0.24, y: 0.44, scale: 0.3 }, { x: 0.76, y: 0.44, scale: 0.3 }], captionY: 0.66 },
  '9x16': { aspect: '9:16', width: 1080, height: 1920, label: '9:16', logo: { x: 0.16, y: 0.06, scale: 0.075 }, photo: [{ x: 0.5, y: 0.3, scale: 0.17 }, { x: 0.5, y: 0.3, scale: 0.17 }], captionY: 0.74 },
  '1x1': { aspect: '1:1', width: 1080, height: 1080, label: '1:1', logo: { x: 0.12, y: 0.09, scale: 0.12 }, photo: [{ x: 0.5, y: 0.3, scale: 0.28 }, { x: 0.5, y: 0.3, scale: 0.28 }], captionY: 0.69 },
  '4x5': { aspect: '4:5', width: 1080, height: 1350, label: '4:5', logo: { x: 0.14, y: 0.08, scale: 0.1 }, photo: [{ x: 0.5, y: 0.3, scale: 0.22 }, { x: 0.5, y: 0.3, scale: 0.22 }], captionY: 0.71 },
};
export const compositionId = (id: string, shape: ShapeId = '16x9') => (shape === '16x9' ? id : `${id}-${shape}`);

export type ReelSpec = {
  id: string;
  video: string; // public/sources/<video>.mp4
  layout: PreviewLayoutId;
  outro: string | null; // closing scene; replaces the branded end card
  music: string; // public/music/<music>.mp3 (CC0)
  niche?: string | null; // industry examples only
  cutout: boolean; // a person is in view for the whole clip: cut them out over a brand-colour backdrop (16:9 only)
  imagePreset: ImagePresetId;
  intro: string; // opening scene (title scene or photo scene)
  transition: string;
  logoDesign: string;
  lowerThird: string;
  headlineDesign: string;
  promoDesign: string;
  effect: string;
  look: string;
  captionPreset: string;
  colors: [string, string];
  brand: {
    businessName: string;
    headline: string;
    tagline: string;
    offer: string;
    cta: string;
    phone: string;
    website: string;
    email: string;
    instagram: string;
    logo: string; // public/biz/<logo>
    images: string[]; // public/biz/<name>.jpg — first is the main picture
  };
};

// Timeline windows as fractions of the video. The end card takes the last 20% (endCardFrames).
const W = {
  transition: [0, 0.1],
  logo: [0.08, 0.34],
  lowerThird: [0.1, 0.34],
  headline: [0.34, 0.58],
  captions: [0.36, 0.58],
  photo: [0.58, 0.8],
  promo: [0.58, 0.8],
  cornerLogo: [0.34, 0.8],
  effect: [0, 0.8],
} as const;

// Promo designs differ in where they draw; the photo card goes on the opposite side. Placements keep them on screen
// and clear of the photo card and captions row (measured with DesignSheet).
const PROMO_ON_LEFT = new Set(['rve-animated-list']);
const PROMO_PLACE: Record<string, Partial<PreviewLayer>> = {
  'promo-cta': { x: 0.75, y: 0.52, scale: 0.56 },
  'rve-notification-pop': { x: 0.66, y: 0.28, scale: 0.66 },
};
// Background effects are drawn softly so the footage stays the star.
const EFFECT_OPACITY = 0.5;

/** Where part A of the reel (the slider comparison) starts in the video: just after the brand transition. */
export const compareFrom = (spec: Pick<ReelSpec, 'video'>) => Math.round(W.transition[1] * videoFrames(spec));

export const videoFrames = (spec: Pick<ReelSpec, 'video'>) => (sourceFrames as Record<string, number>)[spec.video] ?? 300;

export function buildInputProps(spec: ReelSpec, shape: ShapeId = '16x9'): PreviewInputProps {
  const sh = SHAPES[shape];
  const L = videoFrames(spec);
  const at = (f: number) => Math.round(f * L);
  const win = (w: readonly [number, number]) => ({ startFrame: at(w[0]), endFrame: at(w[1]) - 1 });
  const img = (name: string) => staticFile(`biz/${name}.jpg`);
  const logoUrl = staticFile(`biz/${spec.brand.logo}`);
  const [main, second, ...rest] = spec.brand.images;
  const mainUrl = img(main);
  const secondUrl = img(second ?? main);
  const [primary, accent] = spec.colors;

  const photoLeft = !PROMO_ON_LEFT.has(spec.promoDesign);
  const layers: PreviewLayer[] = [
    createLayer('logo', { ...sh.logo, imageUrl: logoUrl, ...win(W.cornerLogo) }),
    createLayer(spec.layout === 'service-promotion' ? 'serviceImage' : 'productImage', {
      ...(shape === '16x9' ? sh.photo[photoLeft ? 0 : 1] : sh.photo[0]),
      imageUrl: mainUrl,
      imageUrls: [secondUrl, ...rest.map(img)],
      imageStyle: presetStyle(spec.imagePreset, sh.aspect, false),
      animation: 'pop',
      ...win(W.photo),
    }),
  ];

  let settings: PersonalizationPreviewSettings = createDefaultPreviewSettings({
    layout: spec.layout,
    aspectRatio: sh.aspect,
    layers,
    brandColors: { primary, accent, text: '#ffffff', backgroundDim: 0.22 },
    durationInFrames: L,
    fps: FPS,
    showEndCard: true,
  });
  const ctx = {
    businessName: spec.brand.businessName,
    headline: spec.brand.headline,
    offer: spec.brand.offer,
    cta: spec.brand.cta,
    tagline: spec.brand.tagline,
    phone: spec.brand.phone,
    website: spec.brand.website,
    logoUrl,
    productUrl: mainUrl,
    serviceUrl: secondUrl,
  };

  // Overlay designs, each in its own window. addDesignTemplate keeps every one as its own layer.
  const timed: [string, readonly [number, number]][] = [
    [spec.effect, W.effect],
    [spec.transition, W.transition],
    [spec.logoDesign, W.logo],
    [spec.lowerThird, W.lowerThird],
    [forShape(spec.headlineDesign, shape !== '16x9'), W.headline],
    [spec.promoDesign, W.promo],
  ];
  for (const [id, w] of timed) {
    const before = settings.layers.length;
    settings = addDesignTemplate(settings, id, ctx);
    if (settings.layers.length === before) throw new Error(`design not added: ${id}`);
    const layer = settings.layers[settings.layers.length - 1];
    const placed = {
      ...layer,
      ...win(w),
      animationDelay: 0,
      ...(shape === '16x9' && id === spec.promoDesign ? PROMO_PLACE[id] ?? {} : {}),
      ...(id === spec.effect ? { opacity: EFFECT_OPACITY } : {}),
    };
    settings = { ...settings, layers: [...settings.layers.slice(0, -1), placed] };
  }
  settings = applyDesignTemplate(settings, forShape(spec.intro, shape !== '16x9'), ctx, 'intro');
  settings = { ...settings, showEndCard: true, look: applyLookPreset(spec.look) };
  // Presenter cutout (the modal's free in-browser background removal). The masks are measured ahead of time (measure-masks.cjs). It is
  // 16:9 only: the cutout draws the clip to fit inside the frame, which would leave bars in 9:16, 1:1 and 4:5.
  if (spec.cutout && shape === '16x9') {
    settings = { ...settings, cutout: { ...DEFAULT_CUTOUT, enabled: true, background: { kind: 'color', color: darken(primary, 0.55) } } };
  }
  if (spec.outro) settings = applyDesignTemplate(settings, forShape(spec.outro, shape !== '16x9'), ctx, 'outro');

  // Voiceover over the video part (not the opening/closing scenes); the reel adds the music underneath from first frame to last
  // (BeforeAfterReel). The voiceover starts a beat in, and every one was checked to end before its clip does
  // (voiceSeconds.json vs sourceFrames.json).
  const clipSeconds = L / FPS;
  const voice = (voiceSeconds as Record<string, number>)[spec.id];
  if (voice === undefined) throw new Error(`no voiceover for ${spec.id}`);
  const voiceStart = Math.max(0, Math.min(0.4, clipSeconds - voice - 0.15));
  settings = {
    ...settings,
    audioTracks: [
      newAudioTrack({ id: 'voice', url: staticFile(`voice/${spec.id}.mp3`), name: `${spec.brand.businessName} voiceover`, kind: 'voiceover', volume: 1, start: voiceStart, fadeOut: 0.15 }),
    ],
  };

  // Captions say what the voiceover says: the written line, with each word timed from a Whisper transcript of the voiceover
  // (scripts/transcribe-voiceovers.mjs -> voiceWords.json), so the highlight lands on the word being said. They stop where the end
  // card starts, and bottom-positioned styles sit above the lower third.
  const base = captionPreset(spec.captionPreset, { primary, accent, text: '#ffffff' });
  const style = base && base.position === 'bottom' ? { ...base, positionY: sh.captionY } : base;
  if (style) {
    const spoken = `${spec.brand.headline.replace(/[.!?]+$/, '')}. ${spec.brand.offer} at ${spec.brand.businessName}. ${spec.brand.cta}.`;
    const transcript = (voiceWords as Record<string, TimedWord[]>)[spec.id];
    if (!transcript?.length) throw new Error(`no transcript for ${spec.id}: run npm run transcribe`);
    const stopAt = 0.8 * clipSeconds;
    const cues = cuesFromVoiceover(spoken, transcript, voice, voiceStart)
      .filter((c) => c.start < stopAt)
      .map((c) => ({ ...c, end: Math.min(c.end, stopAt), words: c.words?.map((w) => ({ ...w, end: Math.min(w.end, stopAt) })) }));
    settings = { ...settings, captions: { enabled: true, cues, style } };
  }
  const contactExtra = endCardExtraLine({ email: spec.brand.email, instagram: spec.brand.instagram, cta: spec.brand.cta });
  return {
    videoUrl: staticFile(`sources/${spec.video}.mp4`),
    posterUrl: null,
    isImageSource: false,
    settings,
    brand: {
      businessName: spec.brand.businessName,
      headline: spec.brand.headline,
      offer: spec.brand.offer,
      cta: spec.brand.cta,
      phone: spec.brand.phone,
      website: spec.brand.website,
      ...(contactExtra ? { contactExtra } : {}),
      logoUrl,
      productUrl: mainUrl,
      serviceUrl: secondUrl,
    },
    audioUrl: null,
  };
}

/** The same input with every sound removed, for the slider part of a reel (the full video in part B carries the audio). */
export const silent = (p: PreviewInputProps): PreviewInputProps => ({
  ...p,
  audioUrl: null,
  settings: { ...p.settings, audio: null, audioTracks: undefined, videoMuted: true },
});
