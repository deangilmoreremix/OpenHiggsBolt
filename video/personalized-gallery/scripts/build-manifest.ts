// Writes src/data/personalizedReels.json for the landing page gallery from the same specs the reels are rendered
// from, so the feature list shown beside each video always matches what is in it. Names come from the app.
// Run: npm run manifest
import { existsSync, writeFileSync } from 'node:fs';
import '@/shared/personalization/templates';
import { getRemotionDesignTemplate } from '@/shared/personalization/templates/registry';
import { ALL_CAPTION_PRESETS } from '@/shared/personalization/preview/captions';
import { PREVIEW_LAYOUTS } from '@/shared/personalization/preview/presets';
import { LABELS, reelSpecs } from '../src/reels';

const name = (id: string) => getRemotionDesignTemplate(id)?.name ?? id;
const captionName = (id: string) => ALL_CAPTION_PRESETS.find((p) => p.id === id)?.label ?? id;
const layoutName = (id: string) => PREVIEW_LAYOUTS.find((l) => l.id === id)?.name ?? id;
const isScene = (id: string) => getRemotionDesignTemplate(id)?.role === 'scene';

// Shapes with a rendered video in public/landing/personalized (16:9 sits at the top level, the others in <shape>/).
const SHAPES = ['16x9', '9x16', '1x1', '4x5'];
const shapePath = (id: string, shape: string) => (shape === '16x9' ? `/landing/personalized/${id}` : `/landing/personalized/${shape}/${id}`);
const shapesOf = (id: string) => SHAPES.filter((sh) => existsSync(`../../public${shapePath(id, sh)}.mp4`) && existsSync(`../../public${shapePath(id, sh)}.jpg`));

const reels = reelSpecs().map((s) => ({
  id: s.id,
  business: s.brand.businessName,
  headline: s.brand.headline,
  demoClip: s.clip,
  video: `/landing/personalized/${s.id}.mp4`,
  poster: `/landing/personalized/${s.id}.jpg`,
  shapes: shapesOf(s.id),
  niche: s.niche,
  features: [
    `Layout: ${layoutName(s.layout)}`,
    `${isScene(s.intro) ? 'Opening scene' : 'Photo scene'}: ${name(s.intro)}`,
    `Transition: ${name(s.transition)}`,
    `Logo animation: ${name(s.logoDesign)}`,
    `Lower third: ${name(s.lowerThird)}`,
    `Animated headline: ${name(s.headlineDesign)}`,
    `${LABELS[s.imagePreset]}`,
    `Promo: ${name(s.promoDesign)}`,
    `Effect: ${name(s.effect)}`,
    LABELS[s.look],
    `${captionName(s.captionPreset)} captions that follow the voiceover`,
    'Voiceover and background music',
    s.outro ? `Closing scene: ${name(s.outro)}` : 'Branded end screen',
    s.outro ? 'Logo, colours, offer and call to action' : 'Logo, colours, offer, phone, website, email & handle',
  ],
}));

writeFileSync(process.argv[2] ?? '../../src/data/personalizedReels.json', JSON.stringify(reels, null, 2) + '\n');
console.log(`${reels.length} reels`);
