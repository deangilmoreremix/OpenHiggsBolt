// Prints which reels use a given design id: node out/list-designs.cjs <design-id>   (see npm run list-designs -- <id>)
import { reelSpecs } from '../src/reels';
const want = process.argv[2];
for (const s of reelSpecs()) {
  const used = Object.entries(s).filter(([, v]) => v === want).map(([k]) => k);
  if (used.length) console.log(s.id, used.join(','));
}
