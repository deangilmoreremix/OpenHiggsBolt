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
    { do: 'wait', ms: 15000 },
  ],
  done: null,
  expectVisible: [/download video/i],
  holdMs: 5000,
};
export default def;
