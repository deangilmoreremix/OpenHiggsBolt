import { useEffect, type RefObject } from 'react';
import { annotateSmartSalesHelp } from './smartSalesHelp';

const SHOW_DELAY_MS = 350;

/**
 * Hover and keyboard-focus help for every control inside the studio. Controls are tagged by label
 * (data-help-name / data-help-text) and one floating card is shown next to the one under the pointer or focus.
 * Touch input is skipped on purpose: a hover card would cover the control being tapped.
 */
export const useSmartSalesHelp = (rootRef: RefObject<HTMLElement | null>): void => {
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof document === 'undefined') return undefined;

    annotateSmartSalesHelp(root);
    let queued = false;
    const observer = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; annotateSmartSalesHelp(root); });
    });
    observer.observe(root, { childList: true, subtree: true });

    const card = document.createElement('div');
    card.setAttribute('role', 'tooltip');
    card.dataset.ssHelpCard = 'true';
    card.hidden = true;
    Object.assign(card.style, {
      position: 'fixed', zIndex: '2147483000', maxWidth: '280px', pointerEvents: 'none',
      padding: '10px 12px', borderRadius: '10px', fontSize: '12px', lineHeight: '1.45',
      background: 'rgb(var(--ss-surface))', color: 'rgb(var(--ss-ink))',
      border: '1px solid rgb(var(--ss-brand))', boxShadow: 'var(--ss-shadow)',
    });
    root.appendChild(card); // inside .ss-theme so the theme variables resolve

    let timer: ReturnType<typeof setTimeout> | undefined;
    let current: HTMLElement | null = null;

    const hide = () => { if (timer) clearTimeout(timer); timer = undefined; current = null; card.hidden = true; card.removeAttribute('id'); };
    const place = (target: HTMLElement) => {
      const r = target.getBoundingClientRect();
      const w = card.offsetWidth;
      const h = card.offsetHeight;
      const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
      const below = r.bottom + 8 + h <= window.innerHeight;
      card.style.left = `${left}px`;
      card.style.top = `${below ? r.bottom + 8 : Math.max(8, r.top - h - 8)}px`;
    };
    const show = (target: HTMLElement) => {
      const text = target.dataset.helpText;
      if (!text) return;
      current = target;
      card.textContent = '';
      const title = document.createElement('div');
      title.textContent = target.dataset.helpName || '';
      Object.assign(title.style, { fontWeight: '600', color: 'rgb(var(--ss-brand-text))', marginBottom: '2px' });
      const body = document.createElement('div');
      body.textContent = text;
      card.append(title, body);
      card.id = 'ss-help-card';
      card.hidden = false;
      place(target);
    };
    const find = (el: EventTarget | null): HTMLElement | null =>
      el instanceof Element && !card.contains(el) ? (el.closest('[data-help-text]') as HTMLElement | null) : null;

    const onOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const t = find(e.target);
      if (t === current) return;
      hide();
      if (t) timer = setTimeout(() => show(t), SHOW_DELAY_MS);
    };
    const onFocus = (e: FocusEvent) => { const t = find(e.target); if (t) { hide(); show(t); } };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') hide(); };

    root.addEventListener('pointerover', onOver);
    root.addEventListener('pointerleave', hide);
    root.addEventListener('pointerdown', hide);
    root.addEventListener('focusin', onFocus);
    root.addEventListener('focusout', hide);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', hide, true);

    return () => {
      observer.disconnect();
      hide();
      root.removeEventListener('pointerover', onOver);
      root.removeEventListener('pointerleave', hide);
      root.removeEventListener('pointerdown', hide);
      root.removeEventListener('focusin', onFocus);
      root.removeEventListener('focusout', hide);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', hide, true);
      card.remove();
    };
  }, [rootRef]);
};
