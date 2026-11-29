import type { DemoStudio } from '../studios';

// Free path: load the finished demo project (script + keyframes + clips ship with the app),
// then render the final cut in the browser. No paid call is made.
const def: DemoStudio = {
  id: 'zackd',
  route: '/studio/zackd',
  label: 'Zack D Studio',
  result: 'video',
  steps: [
    { do: 'dialogs' },
    { do: 'click', target: { role: 'button', name: /try the demo project/i }, pause: 1800 },
    { do: 'click', target: { role: 'button', name: /render final cut/i }, pause: 1500 },
    { do: 'wait', ms: 75000 },
  ],
  done: null,
  expectVisible: [/download video/i],
  holdMs: 5000,
  setup: async (page) => {
    // Bring the finished cut into view as soon as the in-browser render completes.
    await page.addInitScript(() => {
      const t = setInterval(() => {
        const el = document.getElementById('z-final');
        if (el) { clearInterval(t); setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 800); }
      }, 500);
    });
  },
};
export default def;
