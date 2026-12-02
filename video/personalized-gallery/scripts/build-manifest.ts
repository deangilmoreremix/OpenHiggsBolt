// Writes src/data/personalizedReels.json for the landing page gallery from the same specs the reels are rendered
// from, so the feature list shown beside each video always matches what is in it. Names come from the app.
// Run: npm run manifest
import { writeFileSync } from 'node:fs';
import '@/shared/personalization/templates';
import { getRemotionDesignTemplate } from '@/shared/personalization/templates/registry';
import { ALL_CAPTION_PRESETS } from '@/shared/personalization/preview/captions';
import { LABELS, reelSpecs } from '../src/reels';

const name = (id: string) => getRemotionDesignTemplate(id)?.name ?? id;
const captionName = (id: string) => ALL_CAPTION_PRESETS.find((p) => p.id === id)?.label ?? id;
const isScene = (id: string) => getRemotionDesignTemplate(id)?.role === 'scene';

const reels = reelSpecs().map((s) => ({
  id: s.id,
  business: s.brand.businessName,
  headline: s.brand.headline,
  demoClip: s.clip,
  niche: s.niche,
  video: `/landing/personalized/${s.id}.mp4`,
  poster: `/landing/personalized/${s.id}.jpg`,
  features: [
    `${isScene(s.intro) ? 'Opening scene' : 'Photo scene'}: ${name(s.intro)}`,
    `Transition: ${name(s.transition)}`,
    `Logo animation: ${name(s.logoDesign)}`,
    `Lower third: ${name(s.lowerThird)}`,
    `Animated headline: ${name(s.headlineDesign)}`,
    `${LABELS[s.imagePreset]}`,
    `Promo: ${name(s.promoDesign)}`,
    `Effect: ${name(s.effect)}`,
    LABELS[s.look],
    `${captionName(s.captionPreset)} captions`,
    'Branded end screen',
    'Logo, colours, offer, phone & website',
  ],
}));

writeFileSync(process.argv[2] ?? '../../src/data/personalizedReels.json', JSON.stringify(reels, null, 2) + '\n');
console.log(`${reels.length} reels`);
