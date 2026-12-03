import type { Locator, Page } from '@playwright/test';

/** Injects a visible cursor + click ripple so recordings read like a real user. */
export async function installCursor(page: Page): Promise<void> {
  // Hide the Next.js dev overlay / "N Issues" badge so it never appears in a recording.
  await page.addInitScript(() => {
    const css = 'nextjs-portal,[data-nextjs-toast],[data-nextjs-dev-tools-button]{display:none!important}';
    const add = () => {
      const st = document.createElement('style');
      st.textContent = css;
      document.head.appendChild(st);
    };
    if (document.head) add();
    else addEventListener('DOMContentLoaded', add);
  });
  await page.addInitScript(() => {
    const boot = () => {
      if (document.getElementById('__demo_cursor')) return;
      const c = document.createElement('div');
      c.id = '__demo_cursor';
      c.style.cssText =
        'position:fixed;z-index:2147483647;width:22px;height:22px;border-radius:50%;' +
        'background:rgba(255,255,255,.9);border:2px solid #111;box-shadow:0 2px 10px rgba(0,0,0,.45);' +
        'pointer-events:none;transform:translate(-50%,-50%);left:-50px;top:-50px;transition:transform .12s';
      document.documentElement.appendChild(c);
      addEventListener('mousemove', (e) => {
        c.style.left = e.clientX + 'px';
        c.style.top = e.clientY + 'px';
      }, true);
      addEventListener('mousedown', () => (c.style.transform = 'translate(-50%,-50%) scale(.7)'), true);
      addEventListener('mouseup', () => (c.style.transform = 'translate(-50%,-50%) scale(1)'), true);
    };
    if (document.readyState !== 'loading') boot();
    else addEventListener('DOMContentLoaded', boot);
  });
}

export const hold = (page: Page, ms: number) => page.waitForTimeout(ms);

/** Eased pointer travel to the centre of the element, then click. */
export async function humanClick(page: Page, target: Locator, opts: { pause?: number } = {}): Promise<void> {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) throw new Error('humanClick: target has no bounding box');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 28 });
  await hold(page, 180);
  await page.mouse.down();
  await hold(page, 70);
  await page.mouse.up();
  await hold(page, opts.pause ?? 450);
}

/** Types like a person: per-character delay, with a pause before and after. */
export async function humanType(page: Page, target: Locator, text: string, delay = 55): Promise<void> {
  await humanClick(page, target, { pause: 250 });
  await target.pressSequentially(text, { delay });
  await hold(page, 500);
}
