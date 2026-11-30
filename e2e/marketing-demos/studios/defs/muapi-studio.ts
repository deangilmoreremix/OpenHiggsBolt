import type { DemoStudio } from '../studios';

const P = 'public/media/promptfeed/previews';
const O = 'http://localhost:3111/__demo_media__/image';

const MODEL = {
  name: 'flux-dev-image',
  category: 'Text to Image',
  group_of: 'image',
  is_enabled: true,
  is_coming_soon: false,
  endpoint_url: 'flux-dev-image',
  blurb: 'Fast, high-fidelity text-to-image',
  required_fields: ['prompt'],
  input_fields: ['prompt', 'aspect_ratio', 'num_images'],
  input_schema: {
    schemas: {
      input_data: {
        'x-order-properties': ['prompt', 'aspect_ratio', 'num_images'],
        properties: {
          prompt: { type: 'string', title: 'Prompt', description: 'Describe the image you want', field: 'prompt' },
          aspect_ratio: { type: 'string', title: 'Aspect ratio', enum: ['1:1', '4:5', '16:9', '9:16'], default: '4:5' },
          num_images: { type: 'integer', title: 'Images', default: 1, minimum: 1, maximum: 4 },
        },
      },
    },
  },
};
const MODEL2 = { ...MODEL, name: 'nano-banana-pro', endpoint_url: 'nano-banana-pro', blurb: 'Precise text rendering and editing' };

const study: DemoStudio = {
  id: 'muapi-studio', route: '/studio/muapi-studio', label: 'Muapi Studio', result: 'image',
  files: {
    image: [
      `${P}/2783_premium-photorealistic-fashion-commercial-and-behind-the-sce.jpg`,
      'public/academy/08-ai-fashion-and-virtual-tryon/templates/examples/fashion-lookbook-model.jpg',
      'public/academy/08-ai-fashion-and-virtual-tryon/templates/examples/linen-shirt-vto.jpg',
      'public/academy/ugc/images/character-anchor.jpg',
    ],
  },
  setup: async (page) => {
    const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    let n = 0;
    await page.route('**/api/v1/**', (route) => {
      const req = route.request();
      const { pathname } = new URL(req.url());
      const p = pathname.replace(/^\/api\/v1\//, '');
      if (p === 'models') return route.fulfill(json({ models: [MODEL, MODEL2] }));
      if (/^models\/[^/]+\/estimate-cost$/.test(p)) return route.fulfill(json({ cost: 0.04 }));
      if (/^models\//.test(p)) return route.fulfill(json(MODEL));
      if (p === 'history') {
        return route.fulfill(json({ items: [], next_cursor: null }));
      }
      if (p === 'account/balance') return route.fulfill(json({ balance: 1000 }));
      if (/^predictions\/[^/]+\/result$/.test(p)) {
        const i = Number(/demo-(\d+)/.exec(p)?.[1] ?? 1) - 1;
        return route.fulfill(json({ status: 'completed', outputs: [`${O}/${i % 4}`], cost: { amount_usd: 0.04 } }));
      }
      if (req.method() === 'POST') return route.fulfill(json({ request_id: `demo-${++n}`, status: 'processing', cost: { amount_usd: 0.04 } }));
      return route.fulfill(json({ ok: true }));
    });
  },
  steps: [
    { do: 'wait', ms: 1500 },
    { do: 'type', target: { selector: 'textarea' }, text: 'Premium fashion and lifestyle campaign, studio shoot, soft natural light, commercial look' },
    { do: 'click', target: { role: 'button', name: /generate/i, nth: 'last' } },
  ],
  done: null,
  expectVisible: [/flux-dev-image/i],
};
export default study;
