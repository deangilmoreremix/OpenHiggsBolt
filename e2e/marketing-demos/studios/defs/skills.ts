import type { DemoStudio } from '../studios';

const P = 'public/media/promptfeed';

// Browse the Recipes library, filter to Social, open the "Social Pack" workflow and run it.
// Only image steps run, against the mocked MuAPI proxy.
const def: DemoStudio = {
  id: 'skills',
  route: '/studio/skills',
  label: 'Recipes',
  result: 'image',
  files: { image: ['public/academy/08-ai-fashion-and-virtual-tryon/templates/examples/linen-shirt-vto.jpg'] },
  steps: [
    { do: 'click', target: { role: 'button', name: /^social$/i }, pause: 1400 },
    { do: 'click', target: { role: 'button', name: /^all$/i }, pause: 1000 },
    { do: 'click', target: { role: 'button', name: /^social$/i }, pause: 1200 },
    { do: 'click', target: { selector: 'div.rounded-lg:has(h3:text-is("Social Pack")) button' }, pause: 1200 },
    { do: 'type', target: { selector: '[role=dialog] input[type=text]' }, text: 'Linen Edit spring fashion collection' },
    { do: 'click', target: { selector: '[role=dialog] button:has-text("Run workflow")' } },
    { do: 'wait', ms: 9000 },
  ],
  done: null,
  expectVisible: [/Social Pack/, /Open \/ download/],
  holdMs: 3000,
};
export default def;
