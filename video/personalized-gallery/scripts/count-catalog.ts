// Counts the styles the Personalization modal offers, straight from the app's registries (nothing hand-counted), and writes
// src/data/freeStyleCounts.json for the landing page. Every design here is browser-exportable, i.e. free to render.
// Run: npm run count-catalog
import { writeFileSync } from 'node:fs';
import '@/shared/personalization/templates';
import { listRemotionDesignTemplates } from '@/shared/personalization/templates/registry';
import { ALL_CAPTION_PRESETS } from '@/shared/personalization/preview/captions';
import { PREVIEW_LAYOUTS } from '@/shared/personalization/preview/presets';
import { IMAGE_PRESET_ORDER } from '@/shared/personalization/preview/imagePresets';
import { LOOK_PRESETS } from '@/shared/personalization/preview/effects';

const all = listRemotionDesignTemplates();
const byCategory: Record<string, number> = {};
const byRole: Record<string, number> = {};
let browserExport = 0;
let notExportable: string[] = [];
for (const t of all) {
  byCategory[t.category] = (byCategory[t.category] ?? 0) + 1;
  byRole[String((t as { role?: string }).role ?? 'overlay')] = (byRole[String((t as { role?: string }).role ?? 'overlay')] ?? 0) + 1;
  if (t.capabilities?.browserExport) browserExport++;
  else notExportable.push(t.id);
}
if (notExportable.length) throw new Error(`not browser-exportable (not free): ${notExportable.join(', ')}`);
const counts = [
  { id: 'designs', label: 'Animated designs', value: all.length, note: 'headlines, logo reveals, lower thirds, effects, transitions, charts and more' },
  { id: 'scenes', label: 'Full-screen scenes', value: byCategory['full-scene'] ?? 0, note: 'intros and outros built from your logo, photos and colours' },
  { id: 'captions', label: 'Caption looks', value: ALL_CAPTION_PRESETS.length, note: 'word-by-word highlights in brand and trending styles' },
  { id: 'transitions', label: 'Transitions', value: byCategory['transition'] ?? 0, note: 'wipes, flips, zooms and film burns between scenes' },
  { id: 'headlines', label: 'Animated headlines', value: byCategory['animated-headline'] ?? 0, note: 'kinetic, typed, glitch and brush-stroke text' },
  { id: 'logos', label: 'Logo reveals', value: byCategory['logo-reveal'] ?? 0, note: 'your logo, animated in' },
  { id: 'imageStyles', label: 'Photo styles', value: IMAGE_PRESET_ORDER.length, note: 'floating card, polaroid, collage, split screen and more' },
  { id: 'looks', label: 'Colour looks', value: LOOK_PRESETS.length, note: 'warm, cinematic, vivid, cool, vintage, black & white' },
  { id: 'layouts', label: 'Layouts', value: PREVIEW_LAYOUTS.length, note: 'introduction, product, service, offer and branded ending' },
  { id: 'shapes', label: 'Video shapes', value: 4, note: '16:9, 9:16, 1:1 and 4:5 from one personalization' },
];
writeFileSync(process.argv[2] ?? '../../src/data/freeStyleCounts.json', JSON.stringify(counts, null, 2) + '\n');
console.log(JSON.stringify({ byCategory, byRole, counts: counts.map((c) => `${c.label}: ${c.value}`) }, null, 1));
