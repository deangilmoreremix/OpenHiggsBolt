import type { DemoStudio } from '../studios';

const studio: DemoStudio = {
  id: 'motion-director',
  route: '/studio/motion-director',
  label: 'Motion Director',
  result: 'video',
  steps: [
    { do: 'type', target: { selector: 'textarea' }, text: 'Make a 20-second launch teaser with a bold title card, animated stats and a closing logo' },
    { do: 'click', target: { role: 'button', name: /^generate$/i }, pause: 1500 },
    { do: 'click', target: { selector: '[data-testid="create-without-ai"]' }, pause: 1500 },
    { do: 'wait', ms: 4000 },
    { do: 'shot', name: '05-storyboard' },
    { do: 'click', target: { role: 'button', name: /approve & build film/i }, pause: 1500 },
    // The build runs in the browser; the click waits for the finished film card, then opens the editable timeline.
    { do: 'click', target: { selector: '[data-testid="film-open-workbench"]' }, pause: 2500 },
    { do: 'wait', ms: 5000 },
  ],
  done: null,
  expectVisible: [/export video/i],
  holdMs: 3000,
};

export default studio;
