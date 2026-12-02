'use client';
import { useEffect, useRef, useState, type AnimationEvent, type HTMLAttributes, type ReactNode } from 'react';

/**
 * Reveals children with the project's existing `animate-fade-in-up` animation
 * once they scroll into view. No animation library required. Honors
 * prefers-reduced-motion by showing content immediately.
 */
export default function Reveal({
  children,
  className = '',
  delay = 0,
  as: Tag = 'div',
  rootMargin = '0px 0px -10% 0px',
  ...rest
}: Omit<HTMLAttributes<HTMLElement>, 'children' | 'className'> & {
  children: ReactNode;
  className?: string;
  delay?: number;
  as?: 'div' | 'li' | 'section' | 'article';
  /**
   * IntersectionObserver margin. The default waits until the element clears
   * the bottom 10% of the screen; pass '0px' for content at the very end of the
   * page (the footer), which can never scroll that high.
   */
  rootMargin?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // hidden -> animating -> done. Under reduced motion it goes straight to done.
  // The animation class is dropped once it ends: its final transform would
  // otherwise stay on this element and make it the containing block for any
  // `position: fixed` child (the card "Open in..." picker), trapping that
  // overlay inside the card instead of covering the page.
  const [phase, setPhase] = useState<'hidden' | 'animating' | 'done'>('hidden');

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setPhase('done');
      return;
    }
    if (typeof IntersectionObserver === 'undefined') {
      setPhase('done');
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          io.disconnect();
          // Reduced motion may have been switched on since mount: then just show it.
          const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
          setPhase(reduced ? 'done' : 'animating');
        }
      },
      { rootMargin, threshold: 0.1 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [rootMargin]);

  const stateClass = phase === 'hidden' ? 'opacity-0' : phase === 'animating' ? 'animate-fade-in-up' : '';
  return (
    <Tag
      {...rest}
      ref={ref as never}
      className={`${className} ${stateClass}`}
      // 'both' keeps the hidden start state through the delay (with the class's
      // 'forwards' alone, content flashed visible, then vanished, then faded in).
      style={phase === 'animating' ? { ...rest.style, animationDelay: `${delay}ms`, animationFillMode: 'both' } : rest.style}
      onAnimationEnd={(e: AnimationEvent<HTMLElement>) => {
        rest.onAnimationEnd?.(e);
        if (e.target === e.currentTarget) setPhase('done');
      }}
    >
      {children}
    </Tag>
  );
}
