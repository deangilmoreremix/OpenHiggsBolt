import type { DemoStudio } from '../studios';

const P = 'public/media/promptfeed/previews';

const def: DemoStudio = {
  id: 'thumbnail-studio',
  route: '/studio/thumbnail-studio',
  label: 'Thumbnail Studio',
  result: 'image',
  files: {
    image: [
      `${P}/2783_premium-photorealistic-fashion-commercial-and-behind-the-sce.jpg`,
      `${P}/1507_15-second-hyper-realistic-cinematic-luxury-jewelry-commercia.jpg`,
    ],
  },
  gated: true,
  steps: [
    { do: 'click', target: { role: 'button', name: /^Gaming$/ }, pause: 900 },
    { do: 'click', target: { role: 'button', name: /^Neon Glow$/ }, pause: 900 },
    { do: 'type', target: { selector: 'textarea', nth: 0 }, text: ' Streamer reacting to a huge win, glowing neon title "INSANE COMEBACK"' },
    { do: 'click', target: { role: 'button', name: /generate thumbnail/i } },
    { do: 'wait', ms: 5000 },
  ],
  done: null,
  expectVisible: [/Epic gaming thumbnail/],
  holdMs: 4000,
  setup: async (page) => {
    // Supabase REST (thumbnails history/community gallery + insert): resolve with empty/ok.
    await page.route('**/rest/v1/**', (route) => {
      const m = route.request().method();
      return route.fulfill({
        status: m === 'GET' ? 200 : 201,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: m === 'GET' ? '[]' : '',
      });
    });
  },
};
export default def;
