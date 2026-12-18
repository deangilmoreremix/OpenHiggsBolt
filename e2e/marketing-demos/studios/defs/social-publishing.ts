import type { DemoStudio } from '../studios';

const P = 'public/media/promptfeed';
const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

// Connected accounts MuAPI would list for the demo user (shape: platform_name, id, account_name).
const ACCOUNTS = [
  { id: 4101, platform_name: 'youtube', account_name: 'Smart Video Channel', account_image: '' },
  { id: 4102, platform_name: 'instagram', account_name: '@smartvideo.studio', account_image: '' },
  { id: 4103, platform_name: 'tiktok', account_name: '@smartvideo', account_image: '' },
];

const def: DemoStudio = {
  id: 'social-publishing',
  route: '/studio/video',
  label: 'Social Publishing',
  result: 'video',
  files: { video: [`${P}/videos/1521_luxury-diamond-ring-commercial-storyboard.mp4`] },
  gated: true,
  // The publish modal shows the media URL: make it look like a real CDN, not the dev server.
  mediaOrigin: 'https://cdn.smartvid.app',
  mediaExtensions: true,
  videoPoster: 'public/media/promptfeed/previews/1521_luxury-diamond-ring-commercial-storyboard.jpg',
  setup: async (page) => {
    // Nothing here ever reaches a real platform: every publish endpoint is answered locally.
    await page.route('**/api/v1/social/ext/accounts**', (route) => route.fulfill(json({ accounts: ACCOUNTS })));
    await page.route('**/api/social/accounts**', (route) => route.fulfill(json({ accounts: ACCOUNTS })));
    // Local media gets "uploaded" first; hand back a public-looking https URL (never fetched).
    await page.route('**/api/v1/upload_file**', (route) => route.fulfill(json({ url: 'https://cdn.example.com/demo/diamond-ring.mp4' })));
    await page.route(/\/api\/v1\/(youtube|instagram|tiktok|facebook|linkedin|pinterest|threads|x)-(publish|set-thumbnail)$/, (route) =>
      route.fulfill(json({ request_id: 'demo-publish-1', status: 'processing' })),
    );
    await page.route('**/api/v1/predictions/demo-publish-1/result', (route) =>
      route.fulfill(json({
        status: 'completed',
        output: { url: 'https://www.youtube.com/watch?v=demoRing123', video_id: 'demoRing123' },
      })),
    );
  },
  steps: [
    { do: 'type', target: { selector: 'textarea' }, text: 'A slow cinematic push-in on a luxury diamond ring on velvet, soft bokeh' },
    { do: 'click', target: { role: 'button', name: /^generate$/i } },
    { do: 'wait', ms: 3500 },
    { do: 'click', target: { title: 'Post this to a social network' }, pause: 1800 },
    { do: 'type', target: { selector: 'input[placeholder="What is this post about?"]' }, text: 'Launching our new diamond ring collection' },
    { do: 'type', target: { selector: '#social-post-title' }, text: 'Forever Starts Here: The New Diamond Collection' },
    { do: 'click', target: { selector: '#social-publish-title' }, pause: 800 },
    { do: 'click', target: { selector: '[aria-labelledby="social-publish-title"] button:has-text("Continue")', nth: 'last' }, pause: 1500 },
    { do: 'wait', ms: 3500 },
    { do: 'click', target: { selector: '[aria-labelledby="social-publish-title"] button:has-text("Continue")', nth: 'last' }, pause: 1800 },
    { do: 'wait', ms: 2000 },
    { do: 'shot', name: '41-dest' },
    { do: 'click', target: { selector: '[role="checkbox"]' }, pause: 1500 },
    { do: 'click', target: { selector: '[aria-labelledby="social-publish-title"] button:has-text("Continue")', nth: 'last' }, pause: 2000 },
    { do: 'shot', name: '50-review' },
    { do: 'click', target: { selector: '[aria-labelledby="social-publish-title"] button:text-is("Publish")', nth: 'last' }, pause: 1000 },
    { do: 'wait', ms: 5000 },
  ],
  done: null,
  expectVisible: [/published successfully/i],
  holdMs: 4000,
};
export default def;
