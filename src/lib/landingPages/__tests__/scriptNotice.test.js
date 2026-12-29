import { describe, expect, it } from 'vitest';
import { adaptWorkerProfile } from '../enhance/workerProfile.js';

const NOTICE = 'Notice: This page displays a fallback because interactive scripts did not run. Possible causes include disabled JavaScript or failure to load scripts or stylesheets.';
const REAL = 'Python is a programming language that lets you work quickly and integrate systems more effectively.';

describe('no-JavaScript warnings from a website', () => {
  it('are removed from the description and hero text, keeping the real words', () => {
    const out = adaptWorkerProfile({ about_text: `${NOTICE} ${REAL}`, headlines: [{ text: 'Python', subtext: NOTICE }] });
    expect(out.description).toBe(REAL);
    expect(out.headlines[0].subtext).toBe('');
  });
  it('fall back to the meta description when nothing else is left', () => {
    expect(adaptWorkerProfile({ about_text: NOTICE, brand: { messaging: REAL } }).description).toBe(REAL);
  });
  it('leave ordinary text about JavaScript alone', () => {
    const text = 'We teach JavaScript to beginners.\nSmall classes.';
    expect(adaptWorkerProfile({ about_text: text }).description).toBe(text);
  });
});
