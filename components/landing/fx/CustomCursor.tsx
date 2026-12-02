'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DESKTOP_MOTION } from './gsap';

/** Elements that make the ring grow. */
const INTERACTIVE = 'a, button, [role="button"], summary, label, [data-cursor]';
/**
 * Where the follower steps aside: dialogs (Personalization Modal, prompt
 * modal, pickers), the embedded studio and anything that opts out, form
 * fields (the text caret matters there) and iframes (they swallow pointer
 * events, so the ring would freeze at their edge).
 */
const HIDE_OVER = '[role="dialog"], [aria-modal="true"], [data-lenis-prevent], #studio, [data-cursor="none"], input, textarea, select, iframe';

/** Ring easing per frame: lower trails further behind the pointer. */
const RING_EASE = 0.18;

/** True when the follower should be hidden over this element. */
export function cursorHiddenOver(el: Element | null): boolean {
  return Boolean(el?.closest?.(HIDE_OVER));
}

/** True when the ring should grow over this element. */
export function cursorGrowsOver(el: Element | null): boolean {
  return Boolean(el?.closest?.(INTERACTIVE));
}

/**
 * A glowing ring that trails the mouse and grows over links and buttons, with
 * a small dot at the pointer. It accents the normal cursor, which stays visible
 * everywhere, so nothing becomes harder to click.
 *
 * Desktop only: a fine pointer, a wide screen and no reduced-motion preference
 * (DESKTOP_MOTION). Moves with transforms in one rAF loop that sleeps while the
 * ring is at rest. Rendered in a portal so no transformed ancestor can offset it.
 */
export default function CustomCursor() {
  const [enabled, setEnabled] = useState(false);
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia(DESKTOP_MOTION);
    const sync = () => setEnabled(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const dot = dotRef.current;
    const ring = ringRef.current;
    if (!dot || !ring) return;

    const target = { x: -100, y: -100 };
    const pos = { x: -100, y: -100 };
    let frame = 0;
    let visible = false;

    const setVisible = (next: boolean) => {
      if (next === visible) return;
      visible = next;
      dot.dataset.visible = String(next);
      ring.dataset.visible = String(next);
    };

    const tick = () => {
      pos.x += (target.x - pos.x) * RING_EASE;
      pos.y += (target.y - pos.y) * RING_EASE;
      ring.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`;
      // Sleep once the ring has caught up; the next move wakes it.
      frame = Math.abs(target.x - pos.x) + Math.abs(target.y - pos.y) > 0.3 ? requestAnimationFrame(tick) : 0;
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return setVisible(false);
      const over = e.target instanceof Element ? e.target : null;
      if (cursorHiddenOver(over)) return setVisible(false);
      target.x = e.clientX;
      target.y = e.clientY;
      if (!visible) {
        // Appear at the pointer, not sliding in from the last spot.
        pos.x = target.x;
        pos.y = target.y;
      }
      setVisible(true);
      ring.dataset.grow = String(cursorGrowsOver(over));
      dot.style.transform = `translate3d(${target.x}px, ${target.y}px, 0)`;
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const release = () => (ring.dataset.press = 'false');
    // Leaving or blurring the window mid-press means no pointerup arrives, so
    // clear the pressed state too; otherwise the ring would come back shrunk.
    const onLeave = () => {
      release();
      setVisible(false);
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button === 0) ring.dataset.press = 'true';
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', release, { passive: true });
    window.addEventListener('pointercancel', release, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    window.addEventListener('blur', onLeave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('blur', onLeave);
    };
  }, [enabled]);

  if (!enabled) return null;
  return createPortal(
    <>
      <div ref={ringRef} aria-hidden="true" data-testid="cursor-ring" className="fx-cursor-ring" data-visible="false" />
      <div ref={dotRef} aria-hidden="true" data-testid="cursor-dot" className="fx-cursor-dot" data-visible="false" />
    </>,
    document.body,
  );
}
