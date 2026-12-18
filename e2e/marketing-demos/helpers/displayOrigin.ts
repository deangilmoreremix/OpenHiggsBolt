import type { Page } from '@playwright/test';

/**
 * Recording-only cosmetic: show a production-looking origin wherever the app prints its own URL
 * (for example the published Video Pages link), instead of the local dev server.
 * It rewrites displayed text and read-only input values in the page; real URLs, requests and app code are untouched.
 */
export async function rewriteDisplayedOrigin(page: Page, from: string, to: string): Promise<void> {
  await page.addInitScript(
    ([f, t]) => {
      const fix = () => {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          if (n.nodeValue && n.nodeValue.includes(f)) n.nodeValue = n.nodeValue.split(f).join(t);
        }
        document.querySelectorAll('input,textarea').forEach((el) => {
          const input = el as HTMLInputElement;
          if (input.value && input.value.includes(f) && (input.readOnly || input.disabled)) input.value = input.value.split(f).join(t);
        });
      };
      const start = () => {
        fix();
        new MutationObserver(fix).observe(document.body, { childList: true, subtree: true, characterData: true });
      };
      if (document.body) start();
      else addEventListener('DOMContentLoaded', start);
    },
    [from, to],
  );
}
