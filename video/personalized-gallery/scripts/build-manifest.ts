// Writes src/data/personalizedReels.json for the landing page gallery from the same specs the reels are rendered
// from, so the feature list shown beside each video always matches what is in it. Names come from the app.
// Run: npm run manifest
import { writeFileSync } from 'node:fs';
import '@/shared/personalization/templates';
import { getRemotionDesignTemplate } from '@/shared/personalization/templates/registry';
import { ALL_CAPTION_PRESETS } from '@/shared/personalization/preview/captions';
import { LABELS, reelSpecs } from '../src/reels';

const designName = (id?: string) => (id ? getRemotionDesignTemplate(id)?.name ?? id : undefined);
const captionName = (id: string) => ALL_CAPTION_PRESETS.find((p) => p.id === id)?.label ?? id;

const reels = reelSpecs().map((s) => {
  const features = [
    'Logo & brand colours',
    'Business photos',
    LABELS[s.layout],
    LABELS[s.imagePreset],
    `${designName(s.overlayDesign)} design`,
    `Opening scene: ${designName(s.introScene)}`,
    s.outroScene ? `Closing scene: ${designName(s.outroScene)}` : 'Branded end card',
    s.look ? LABELS[s.look] : undefined,
    `${captionName(s.captionPreset)} captions`,
    'Offer, CTA, phone & website',
  ].filter(Boolean);
  return {
    id: s.id,
    business: s.brand.businessName,
    headline: s.brand.headline,
    sourceRepo: s.source,
    video: `/landing/personalized/${s.id}.mp4`,
    poster: `/landing/personalized/${s.id}.jpg`,
    features,
  };
});

writeFileSync(process.argv[2] ?? '../../src/data/personalizedReels.json', JSON.stringify(reels, null, 2) + '\n');
console.log(`${reels.length} reels`);
