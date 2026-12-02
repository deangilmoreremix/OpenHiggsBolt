'use client';
import { useEffect, useRef, useState } from 'react';
import { DESKTOP_MOTION } from './gsap';

/**
 * A soft, slowly drifting glow for phones and tablets, where the desktop-only
 * Three.js scenes (DesktopOnly3D) never render. Pure CSS: a few blurred,
 * brand-coloured blobs moved with transforms only, so it costs next to nothing.
 *
 * - Renders only where the 3D scene won't (no fine pointer, a narrow screen,
 *   or reduced motion), and only after mount, so desktop never flashes it.
 * - Static under reduced motion (globals.css stops the drift).
 * - Paused while off screen, so it never runs where nobody can see it.
 */
export default function AmbientGlow({
  variant = 'hero',
  className = '',
}: {
  /** 'hero' sits behind the hero copy; 'cta' is wider and dimmer for the closing section. */
  variant?: 'hero' | 'cta';
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // null until mounted: undecided, render nothing.
  const [show, setShow] = useState<boolean | null>(null);

  useEffect(() => {
    if (!window.matchMedia) return setShow(true);
    const mq = window.matchMedia(DESKTOP_MOTION);
    const sync = () => setShow(!mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!show || !el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => {
      el.dataset.paused = entry.isIntersecting ? 'false' : 'true';
    });
    io.observe(el);
    return () => io.disconnect();
  }, [show]);

  if (!show) return null;
  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-testid="ambient-glow"
      data-variant={variant}
      className={`fx-ambient pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      <span className="fx-ambient-blob fx-ambient-blob--a" />
      <span className="fx-ambient-blob fx-ambient-blob--b" />
      <span className="fx-ambient-blob fx-ambient-blob--c" />
    </div>
  );
}
