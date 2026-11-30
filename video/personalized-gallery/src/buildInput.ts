// Builds PreviewInputProps the way the app does: default settings for a layout, then the app's own helpers
// add designs (stacked overlay, opening/closing scene), an image style, a colour look and captions.
import { staticFile } from 'remotion';
import type { PersonalizationPreviewSettings, PreviewInputProps, PreviewLayer, PreviewLayoutId } from '@/shared/personalization/preview/types';
import {
  addDesignTemplate,
  applyDesignTemplate,
  createDefaultPreviewSettings,
  createLayer,
  createLayoutLayers,
} from '@/shared/personalization/preview/presets';
import { presetStyle, type ImagePresetId } from '@/shared/personalization/preview/imagePresets';
import { applyLookPreset } from '@/shared/personalization/preview/effects';
import { captionPreset, scriptToCues } from '@/shared/personalization/preview/captions';

export const FPS = 30;
export const VIDEO_FRAMES = 207; // every source clip is trimmed to 6.9 s

export type ReelSpec = {
  id: string;
  video: string; // public/sources/<video>.mp4
  layout: PreviewLayoutId;
  imagePreset: ImagePresetId;
  overlayDesign?: string;
  introScene?: string;
  outroScene?: string;
  look?: string;
  captionPreset: string;
  captionScript: string;
  colors: [string, string];
  brand: {
    businessName: string;
    headline: string;
    tagline: string;
    offer: string;
    cta: string;
    phone: string;
    website: string;
    logo: string; // public/biz/<logo>
    images: string[]; // public/biz/<name>.jpg — first is the main picture
  };
};

const IMAGE_KINDS = new Set(['productImage', 'serviceImage']);

// The branded end card takes the last 1.5 s of the video (endCardFrames); the layout's layers bow out just before it.
const LAYERS_END = VIDEO_FRAMES - 48;
// Corner widget designs sit top-right, above the business photo.
const WIDGET_DESIGNS = new Set(['rve-notification-pop', 'rve-countdown-timer', 'rve-subscribe-reminder', 'rve-stat-counter']);
const WIDGET_PLACE = { x: 0.68, y: 0.22, scale: 0.62 };
const IMAGE_UNDER_WIDGET = { y: 0.6, scale: 0.24 };

// Layouts without a picture get one beside their text, so every reel shows the business's own photos.
const EXTRA_IMAGE_LAYER: Partial<Record<PreviewLayoutId, Partial<PreviewLayer>>> = {
  'special-offer': { x: 0.76, y: 0.42, scale: 0.3 },
  'business-introduction': { x: 0.76, y: 0.4, scale: 0.3 },
  'branded-ending': { x: 0.76, y: 0.4, scale: 0.28 },
};

export function buildInputProps(spec: ReelSpec): PreviewInputProps {
  const img = (name: string) => staticFile(`biz/${name}.jpg`);
  const logoUrl = staticFile(`biz/${spec.brand.logo}`);
  const [main, ...more] = spec.brand.images;
  const mainUrl = img(main);
  const [primary, accent] = spec.colors;

  let layers = createLayoutLayers(spec.layout, '16:9');
  const extra = EXTRA_IMAGE_LAYER[spec.layout];
  if (extra) layers = [...layers, createLayer('productImage', { ...extra })];
  const widget = spec.overlayDesign ? WIDGET_DESIGNS.has(spec.overlayDesign) : false;
  const endFrame = spec.outroScene ? undefined : LAYERS_END;
  layers = layers.map((layer) => {
    const text: Partial<Record<string, string>> = {
      businessName: spec.brand.businessName,
      headline: spec.brand.headline,
      tagline: spec.brand.tagline,
      offer: spec.brand.offer,
      cta: spec.brand.cta,
    };
    if (layer.kind === 'logo') return { ...layer, imageUrl: logoUrl, scale: 0.13, endFrame };
    if (IMAGE_KINDS.has(layer.kind)) {
      return {
        ...layer,
        ...(widget ? IMAGE_UNDER_WIDGET : {}),
        endFrame,
        imageUrl: mainUrl,
        imageUrls: more.map(img),
        imageStyle: presetStyle(spec.imagePreset, '16:9', false),
      };
    }
    return text[layer.kind] !== undefined ? { ...layer, text: text[layer.kind], endFrame } : { ...layer, endFrame };
  });

  let settings: PersonalizationPreviewSettings = createDefaultPreviewSettings({
    layout: spec.layout,
    layers,
    brandColors: { primary, accent, text: '#ffffff', backgroundDim: 0.22 },
    durationInFrames: VIDEO_FRAMES,
    fps: FPS,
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
    serviceUrl: mainUrl,
  };
  if (spec.overlayDesign) {
    settings = addDesignTemplate(settings, spec.overlayDesign, ctx);
    settings = {
      ...settings,
      layers: settings.layers.map((l) =>
        l.kind === 'design' && l.designId === spec.overlayDesign && !l.id.startsWith('design-intro') && !l.id.startsWith('design-outro')
          ? { ...l, ...(widget ? WIDGET_PLACE : {}), endFrame: endFrame ?? l.endFrame }
          : l,
      ),
    };
  }
  if (spec.introScene) settings = applyDesignTemplate(settings, spec.introScene, ctx, 'intro');
  if (spec.outroScene) settings = applyDesignTemplate(settings, spec.outroScene, ctx, 'outro');
  if (spec.look) settings = { ...settings, look: applyLookPreset(spec.look) };
  const style = captionPreset(spec.captionPreset, { primary, accent, text: '#ffffff' });
  if (style) {
    settings = {
      ...settings,
      captions: { enabled: true, cues: scriptToCues(spec.captionScript, VIDEO_FRAMES / FPS - 1.8, 5), style },
    };
  }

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
      logoUrl,
      productUrl: mainUrl,
      serviceUrl: mainUrl,
    },
    audioUrl: null,
  };
}
