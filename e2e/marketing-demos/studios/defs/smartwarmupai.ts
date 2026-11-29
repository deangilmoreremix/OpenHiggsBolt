import fs from 'fs';
import path from 'path';
import type { DemoStudio } from '../studios';

const APP = (s: string) => `iframe[data-frame="app"] >> internal:control=enter-frame >> ${s}`;

// The dashboard is a built SPA (public/smartwarmupai-app, `pnpm run build:smartwarmupai-app`, gitignored)
// running on its own recorded demo data. Its deep links (/smartwarmupai-app/app/...) are page routes that the
// dev server's Clerk middleware would redirect, so `setup` serves the SPA shell for them locally.
const def: DemoStudio = {
  id: 'smartwarmupai',
  route: '/studio/smartwarmupai',
  label: 'SmartWarmupAI',
  result: 'image',
  gated: true,
  setup: async (page) => {
    const shell = fs.readFileSync(path.resolve('public/smartwarmupai-app/index.html'));
    await page.route(/\/smartwarmupai-app\/(?!.*\.[a-z0-9]+(\?.*)?$)/i, (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: shell }),
    );
  },
  steps: [
    { do: 'wait', ms: 3500 },
    { do: 'click', target: { selector: APP('text=Campaigns') }, pause: 3000 },
    { do: 'click', target: { selector: APP('text=Analytics') }, pause: 3000 },
    { do: 'click', target: { selector: APP('text=Deliverability') }, pause: 3500 },
    { do: 'click', target: { selector: APP('text=Placement tests') }, pause: 4000 },
  ],
  done: null,
  expectVisible: [/SmartWarmupAI/],
  holdMs: 3000,
};
export default def;
