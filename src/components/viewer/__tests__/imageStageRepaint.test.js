// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createImageStage } from '../imageStage.js';

describe('a new picture', () => {
  it('drops "own size" at once, not at the next view change', () => {
    const s = createImageStage({ url: 'https://x.test/small.jpg' });
    document.body.appendChild(s.el);
    const frame = s.el.querySelector('.ims-frame');
    Object.defineProperties(frame, { clientWidth: { value: 800 }, clientHeight: { value: 400 } });
    Object.defineProperties(s.img, { naturalWidth: { value: 200 }, naturalHeight: { value: 100 } });
    s.el.querySelector('[data-tool="actual"]').click();
    s.setUrl('https://x.test/b.jpg');
    expect(s.img.style.objectFit).toBe('contain');
    s.destroy();
  });
});
