import type { DemoStudio } from '../studios';

const P = 'public/media/promptfeed';
const SOURCE = `${P}/previews/3185_colossal-kaiju-vs-fighter-jet-in-coastal-city.jpg`;
const RESULT = 'playwright/demo-media/kaiju-720.mp4'; // 720p copy made by prepare-demo-media.mjs
const ORIGIN = process.env.DEMO_BASE_URL || 'http://localhost:3111';

const studio: DemoStudio = {
  id: 'vfx-studio',
  route: '/studio/vfx-studio',
  label: 'AI VFX Studio',
  result: 'video',
  files: { video: [RESULT], image: [SOURCE] },
  steps: [
    { do: 'click', target: { selector: '[data-vfx-effect="Cyberpunk 2077"]' }, pause: 900 },
    { do: 'upload', input: 0, file: SOURCE },
    { do: 'type', target: { selector: 'textarea' }, text: 'a giant monster attacking a neon coastal city at night' },
    { do: 'click', target: { selector: '[data-vfx-generate]' }, pause: 1500 },
    { do: 'wait', ms: 7500 },
  ],
  // VFX uses /api/vfx/*, not the MuAPI proxy, so the generic done/muapi check does not apply.
  done: null,
  expectVisible: [/your video is ready/i],
  holdMs: 5000,
  setup: async (page) => {
    let polls = 0;
    const json = (route: import('@playwright/test').Route, body: unknown) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    await page.route('**/api/vfx/upload', (r) => json(r, { url: `${ORIGIN}/__demo_media__/image/0` }));
    await page.route('**/api/vfx/generate', (r) => json(r, { request_id: 'demo-vfx-0001' }));
    await page.route('**/api/vfx/status**', (r) => {
      polls += 1;
      if (polls < 2) return json(r, { status: 'processing' });
      return json(r, { status: 'completed', video_url: `${ORIGIN}/__demo_media__/video/0` });
    });
    await page.route('**/api/vfx/cancel', (r) => json(r, { ok: true }));
  },
};

export default studio;
