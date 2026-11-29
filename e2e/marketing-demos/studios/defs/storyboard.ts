import type { DemoStudio } from '../studios';

const P = 'public/media/promptfeed';

const def: DemoStudio = {
  id: 'storyboard',
  route: '/studio/storyboard',
  label: 'Storyboard Planner',
  result: 'video',
  files: { video: [`${P}/videos/1521_luxury-diamond-ring-commercial-storyboard.mp4`] },
  steps: [
    { do: 'type', target: { selector: 'input[placeholder="My Animated Series"]' }, text: 'Diamond Ring Launch' },
    {
      do: 'type',
      target: { selector: 'textarea' },
      text: 'A velvet box opens on a marble table.\nThe diamond ring catches the light in a slow macro shot.\nA hand slides the ring on, camera pulls back.\nThe brand logo fades in over a soft bokeh background.',
    },
    { do: 'click', target: { role: 'button', name: /brief .* scenes/i }, pause: 1200 },
    { do: 'click', target: { role: 'button', name: /generate storyboard/i } },
    { do: 'wait', ms: 6000 },
  ],
  done: null,
  expectVisible: [/regenerate storyboard/i],
  holdMs: 4000,
  // Generate is behind the SMARTVIDEO_GO entitlement (client gate); needs the demo access flag.
  gated: true,
  setup: async (page) => {
    const origin = new URL(page.url() === 'about:blank' ? 'http://localhost:3111' : page.url()).origin;
    await page.route('**/api/storyboard/generate', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ request_id: 'demo-storyboard-1', status: 'processing' }) }),
    );
    await page.route('**/api/storyboard/result**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ request_id: 'demo-storyboard-1', status: 'completed', url: `${origin}/__demo_media__/video/0` }),
      }),
    );
  },
};
export default def;
