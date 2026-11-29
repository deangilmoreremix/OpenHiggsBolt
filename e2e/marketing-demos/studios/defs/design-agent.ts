import type { DemoStudio } from '../studios';

const P = 'public/media/promptfeed/previews';
const origin = process.env.DEMO_BASE_URL || 'http://localhost:3111';

const def: DemoStudio = {
  id: 'design-agent',
  route: '/studio/design-agent',
  label: 'Design Agent',
  result: 'image',
  files: {
    image: [
      `${P}/1521_luxury-diamond-ring-commercial-storyboard.jpg`,
      `${P}/1507_15-second-hyper-realistic-cinematic-luxury-jewelry-commercia.jpg`,
    ],
  },
  gated: true,
  steps: [
    { do: 'type', target: { selector: 'textarea' }, text: 'Design a luxury jewelry launch ad: a diamond ring hero shot on dark velvet, elegant gold typography.' },
    { do: 'click', target: { role: 'button', name: /send message/i } },
    { do: 'wait', ms: 5000 },
  ],
  done: null,
  expectVisible: [/generation complete/i, /here is your hero ad concept/i],
  holdMs: 4000,
  setup: async (page) => {
    page.on('request', (r) => { if (/\/api\//.test(r.url())) require('fs').appendFileSync('/tmp/da-req.log', r.method() + ' ' + r.url() + '\n'); });
    const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    const img = (i: number) => `${origin}/__demo_media__/image/${i}`;
    await page.route('**/api/design-agent/sessions', (route) =>
      route.fulfill(json({ id: 'demo-session-1', name: 'Project 1' })),
    );
    await page.route('**/api/design-agent/chat', (route) => route.fulfill(json({ job_id: 'demo-job-1' })));
    await page.route('**/api/design-agent/jobs**', (route) =>
      route.fulfill(json({
        events: [
          { type: 'tool_call', payload: { name: 'generate_image' } },
          { type: 'text', payload: { content: 'Here is your hero ad concept: a diamond ring on dark velvet with warm gold typography. I also made a close-up variation.' } },
          { type: 'tool_result', payload: { name: 'generate_image', asset: { url: img(0), kind: 'image', asset_label: 'hero-ring-ad' } } },
          { type: 'tool_result', payload: { name: 'generate_image', asset: { url: img(1), kind: 'image', asset_label: 'ring-closeup' } } },
        ],
        cursor: 4,
        done: true,
        status: 'completed',
      })),
    );
    await page.route('**/api/design-agent/assets**', (route) =>
      route.fulfill(json({
        items: [
          { url: img(0), kind: 'image', asset_label: 'hero-ring-ad' },
          { url: img(1), kind: 'image', asset_label: 'ring-closeup' },
        ],
      })),
    );
    await page.route('**/api/design-agent/session-assets**', (route) => route.fulfill(json({ ok: true })));
    await page.route('**/api/design-agent/approve', (route) => route.fulfill(json({ ok: true })));
    await page.route('**/api/design-agent/reject', (route) => route.fulfill(json({ ok: true })));
  },
};
export default def;
