import type { DemoStudio } from '../studios';

const P = 'public/media/promptfeed/previews';
const O = 'http://localhost:3111/__demo_media__/image';

const WORKFLOWS = [
  { id: 'wf-product-launch-kit', name: 'Product Launch Kit', category: 'Commerce', thumbnail: `${O}/0` },
  { id: 'wf-fashion-lookbook', name: 'Fashion Lookbook', category: 'Fashion', thumbnail: `${O}/1` },
  { id: 'wf-coffee-ugc-ad', name: 'UGC Coffee Ad', category: 'Marketing', thumbnail: `${O}/2` },
  { id: 'wf-skincare-promo', name: 'Skincare Promo Stills', category: 'Beauty', thumbnail: `${O}/3` },
  { id: 'wf-jewelry-hero', name: 'Jewelry Hero Shots', category: 'Commerce', thumbnail: `${O}/4` },
  { id: 'wf-winter-travel', name: 'Winter Travel Series', category: 'Travel', thumbnail: `${O}/5` },
];

const INPUTS = {
  input_data: {
    type: 'object',
    properties: {
      text_prompt: { type: 'string', title: 'Product Description', description: 'Describe the product and mood' },
      style: { type: 'string', title: 'Style', enum: ['Studio', 'Lifestyle', 'Editorial'], default: 'Studio' },
    },
  },
};

const study: DemoStudio = {
  id: 'workflows', route: '/studio/workflows', label: 'Workflows Studio', result: 'image',
  files: {
    image: [
      '2783_premium-photorealistic-fashion-commercial-and-behind-the-sce.jpg',
      '1507_15-second-hyper-realistic-cinematic-luxury-jewelry-commercia.jpg',
      '2477_30-second-vertical-ai-ugc-product-commercial-for-premium-cof.jpg',
      '1530_cinematic-vertical-beauty-vlog-for-skincare-product.jpg',
      '1521_luxury-diamond-ring-commercial-storyboard.jpg',
      '2216_a-peaceful-winter-night-in-finland.jpg',
    ].map((f) => `${P}/${f}`),
  },
  setup: async (page) => {
    const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    await page.route('**/api/workflow/**', (route) => {
      const { pathname } = new URL(route.request().url());
      const p = pathname.replace(/^\/api\/workflow\//, '');
      if (p === 'get-template-workflows') return route.fulfill(json(WORKFLOWS));
      if (p === 'get-workflow-defs') return route.fulfill(json(WORKFLOWS.slice(0, 3)));
      if (p === 'get-published-workflows') return route.fulfill(json(WORKFLOWS));
      if (/\/api-inputs$/.test(p)) return route.fulfill(json(INPUTS));
      if (/\/node-schemas$/.test(p)) return route.fulfill(json([]));
      if (/^get-workflow-def\//.test(p)) return route.fulfill(json({ nodes: [], edges: [] }));
      if (/\/api-execute$/.test(p)) return route.fulfill(json({ run_id: `run-demo-${Date.now()}` }));
      if (/^run\/[^/]+\/api-outputs$/.test(p)) {
        return route.fulfill(json({
          status: 'completed',
          outputs: [0, 1, 2, 3].map((i) => ({ id: `output_${i + 1}`, type: 'image_url', value: `${O}/${i}` })),
        }));
      }
      return route.fulfill(json({ ok: true }));
    });
  },
  steps: [
    { do: 'wait', ms: 1500 },
    { do: 'click', target: { text: /^Product Launch Kit$/ }, pause: 1800 },
    { do: 'type', target: { selector: 'textarea' }, text: 'Fashion lookbook set: studio shoot, character sheet, street style and candid portraits, soft natural light' },
    { do: 'click', target: { role: 'button', name: /run workflow/i } },
  ],
  done: null,
  holdMs: 8000,
  expectVisible: [/workflow results/i, /generation complete/i],
};
export default study;
