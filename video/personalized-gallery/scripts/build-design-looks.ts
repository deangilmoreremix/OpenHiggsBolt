// Writes src/data/designLooks.json for the landing page's scene and transition galleries from the app's own design registry, so the names,
// descriptions and counts always match what the product offers. Run: npm run design-manifest
import { writeFileSync } from 'node:fs';
import { designLooks } from '../src/DesignLook';

const looks = designLooks().map((d) => ({
  id: d.id,
  group: d.group,
  groupLabel: d.group === 'scene' ? 'Scenes' : 'Transitions',
  name: d.name,
  description: d.description,
  video: `/landing/design-looks/${d.id}.mp4`,
  poster: `/landing/design-looks/${d.id}.jpg`,
}));
writeFileSync(process.argv[2] ?? '../../src/data/designLooks.json', JSON.stringify(looks, null, 2) + '\n');
console.log(`${looks.filter((l) => l.group === 'scene').length} scenes, ${looks.filter((l) => l.group === 'transition').length} transitions`);
