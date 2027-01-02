// Writes src/features.json from the app's own help text (tipText.ts, featureTips.ts), so videos and tooltips say the same thing.
//   bun features.mjs
import fs from 'node:fs';
import { FEATURES } from '../../apps/agentsdr/host/overlay/src/components/help/featureTips.ts';
import * as tips from '../../apps/agentsdr/host/overlay/src/components/help/tipText.ts';
const what = tips.LINK_TIPS;
// LinkedIn Jobs is only visible to whoever runs the server, never to a customer, so it gets no video.
const out = Object.entries(FEATURES).filter(([href]) => href !== '/linkedin/jobs').map(([href, f]) => ({ id: href.slice(1).replaceAll('/', '-'), href, name: f.name, what: what[href] ?? '', use: f.use, needs: f.needs ?? '' }));
fs.writeFileSync(new URL('./src/features.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log(out.length, 'features; without a "what" line:', out.filter((f) => !f.what).map((f) => f.href).join(' ') || 'none');
