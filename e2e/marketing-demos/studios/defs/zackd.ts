import type { DemoStudio } from '../studios';

// Free path: load the finished demo project (script, keyframes and animated clips ship with the app),
// then open a finished clip. No paid call is made. (The in-browser "Render final cut" works too, but
// takes minutes under load, so the recording ends on the finished shots instead.)
const def: DemoStudio = {
  id: 'zackd',
  route: '/studio/zackd',
  label: 'Zack D Studio',
  result: 'video',
  steps: [
    { do: 'dialogs' },
    { do: 'click', target: { role: 'button', name: /try the demo project/i }, pause: 2500 },
    { do: 'click', target: { selector: '[data-result-card^="clip:"]', nth: 1 }, pause: 3500 },
  ],
  done: null,
  expectVisible: [/render final cut/i],
  holdMs: 4000,
};
export default def;
