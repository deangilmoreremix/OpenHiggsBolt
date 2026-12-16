// Writes src/data/captionLooks.json for the landing page's caption gallery from the app's own caption presets, so the
// names, groups and "best for" lines always match what the product offers. Run: npm run caption-manifest
import { writeFileSync } from 'node:fs';
import { ALL_CAPTION_PRESETS, CAPTION_PRESET_CATEGORIES, captionPreset } from '@/shared/personalization/preview/captions';
import { CAPTION_STYLE_CONFIGS } from '@/shared/personalization/preview/capite/captionStyles';

const BRAND = { primary: '#B22234', accent: '#F5E6CA', text: '#ffffff' };
const BRAND_NOTES: Record<string, string> = {
  clean: 'Plain white text that takes your brand colours.',
  karaoke: 'The spoken word lights up in your accent colour.',
  boxed: 'Words on a dark box, with the spoken word in your brand colour.',
  brand: 'A solid bar in your brand colour behind white text.',
  headline: 'Big, centred words with the spoken one highlighted.',
};
const groupLabel = (id: string) => CAPTION_PRESET_CATEGORIES.find((c) => c.id === id)?.label ?? id;

const looks = ALL_CAPTION_PRESETS.map((p) => {
  const style = captionPreset(p.id, BRAND)!;
  const cfg = (CAPTION_STYLE_CONFIGS as Record<string, { description?: string; bestFor?: string; fontName?: string }>)[p.id.replace(/^capite-/, '')];
  const isBrand = !p.id.startsWith('capite-');
  return {
    id: p.id,
    name: p.label,
    group: isBrand ? 'brand' : style.category ?? 'trending',
    groupLabel: groupLabel(isBrand ? 'brand' : style.category ?? 'trending'),
    description: isBrand ? BRAND_NOTES[p.id] ?? '' : cfg?.description ?? '',
    bestFor: isBrand ? 'Any business, in your own colours' : cfg?.bestFor ?? '',
    font: cfg?.fontName ?? 'Personalization Sans',
    video: `/landing/caption-looks/${p.id}.mp4`,
    poster: `/landing/caption-looks/${p.id}.jpg`,
  };
});
writeFileSync(process.argv[2] ?? '../../src/data/captionLooks.json', JSON.stringify(looks, null, 2) + '\n');
console.log(`${looks.length} caption looks`);
