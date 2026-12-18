import type { DemoStudio } from '../studios';

const P = 'public/media/promptfeed/previews';

// Public landing page tour: scroll the sections via the nav, run the live embedded studio
// (type a prompt, generate against the mocked API), then pricing and FAQ.
const def: DemoStudio = {
  id: 'landing',
  route: '/',
  label: 'Landing Page',
  result: 'image',
  files: { image: [`${P}/2783_premium-photorealistic-fashion-commercial-and-behind-the-sce.jpg`] },
  steps: [
    { do: 'wait', ms: 2500 },
    { do: 'click', target: { role: 'link', name: /^studio$/i }, pause: 2500 },
    { do: 'type', target: { selector: '#studio textarea' }, text: 'A glass perfume bottle on wet black stone, golden-hour rim light, product photography' },
    { do: 'click', target: { selector: '#studio button:has-text("Generate")' }, pause: 1000 },
    { do: 'wait', ms: 4500 },
    { do: 'shot', name: '50-studio-result' },
    { do: 'click', target: { role: 'link', name: /^workflow$/i }, pause: 3000 },
    { do: 'click', target: { role: 'link', name: /^pricing$/i }, pause: 3500 },
    { do: 'click', target: { role: 'link', name: /^faq$/i }, pause: 2500 },
    { do: 'click', target: { role: 'button', name: /are the landing page demos the real studio/i }, pause: 2500 },
  ],
  done: null,
  expectVisible: [/Questions before you launch/i, /Yes\. Each "Use demo" button opens the actual studio/i],
  holdMs: 3000,
};
export default def;
