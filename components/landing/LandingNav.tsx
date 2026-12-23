'use client';
import { useEffect, useRef, useState, type ComponentType } from 'react';
import Link from 'next/link';
import { motion, useMotionValueEvent, useScroll } from 'motion/react';
import { gsap, ScrollTrigger } from './fx/gsap';
import { PRODUCT_NAME, NAV_ITEMS } from './landingData';
import { CyberWeekCta } from './CyberWeek';
import LandingStudioMenu from './LandingStudioMenu';
import { useReducedMotion } from './useReducedMotion';
import { jumpInProgress } from './fx/SmoothScroll';
import { accumulateScroll, nextHeaderHidden } from './headerVisibility';

/**
 * Landing header. Same links and auth controls as before, plus:
 * - Motion: compacts and darkens once the page scrolls.
 * - Motion: a sliding underline marks the section in view.
 * - GSAP ScrollTrigger: a thin gradient bar shows page progress.
 * - A compact row of the same links on small screens (they were desktop-only).
 * - Slides away while scrolling down, back on any scroll up (headerVisibility.ts);
 *   always shown near the top, during an in-page jump and while focused.
 * - Under reduced motion every change is instant.
 */
export default function LandingNav({ AuthControls }: { AuthControls?: ComponentType | null }) {
  const reducedMotion = useReducedMotion();
  const headerRef = useRef<HTMLElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const hiddenRef = useRef(false);
  hiddenRef.current = hidden;
  const lastY = useRef(0);
  // Distance scrolled in the current direction (see accumulateScroll).
  const run = useRef(0);
  const [active, setActive] = useState<string | null>(null);
  const { scrollY } = useScroll();

  useMotionValueEvent(scrollY, 'change', (y) => {
    setScrolled(y > 24);
    run.current = accumulateScroll(run.current, y - lastY.current);
    lastY.current = y;
    const dy = run.current;
    const pinned = jumpInProgress() || Boolean(headerRef.current?.matches(':focus-within'));
    setHidden((was) => nextHeaderHidden({ y, dy, hidden: was, pinned }));
  });

  // Publish the live header height so sticky bars and anchor offsets can sit
  // right under it (it changes with scroll compaction and screen width).
  useEffect(() => {
    const header = headerRef.current;
    if (!header || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      document.documentElement.style.setProperty('--landing-header-h', `${header.offsetHeight}px`);
      publishVisible();
    });
    ro.observe(header);
    return () => {
      ro.disconnect();
      document.documentElement.style.removeProperty('--landing-header-h');
      document.documentElement.style.removeProperty('--landing-header-visible');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The part of the header on screen: 0 while it is slid away, so the sticky
  // industry bar moves up into the freed space. Jump offsets keep using
  // --landing-header-h (jumps show the header).
  function publishVisible() {
    const header = headerRef.current;
    if (!header) return;
    document.documentElement.style.setProperty(
      '--landing-header-visible',
      `${hiddenRef.current ? 0 : header.offsetHeight}px`,
    );
  }
  useEffect(publishVisible, [hidden]);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const st = ScrollTrigger.create({
      start: 0,
      end: 'max',
      onUpdate: (self) => gsap.set(bar, { scaleX: self.progress }),
    });
    return () => st.kill();
  }, []);

  useEffect(() => {
    const targets = NAV_ITEMS.filter((item) => item.href.startsWith('#')).map((item) => document.querySelector(item.href)).filter(Boolean) as Element[];
    if (!targets.length || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActive(`#${entry.target.id}`);
        });
      },
      { rootMargin: '-45% 0px -50% 0px' },
    );
    targets.forEach((t) => io.observe(t));
    return () => io.disconnect();
  }, []);

  return (
    <motion.header
      ref={headerRef}
      className="sticky top-0 z-40 border-b border-white/10 backdrop-blur-xl"
      animate={{
        backgroundColor: scrolled ? 'rgba(0,0,0,0.82)' : 'rgba(0,0,0,0.55)',
        // 0 (not '0%'): Motion then clears the transform, so the header never
        // becomes the containing block for a fixed popover (the account menu).
        y: hidden ? '-100%' : 0,
      }}
      transition={{ duration: reducedMotion ? 0 : 0.3, ease: [0.16, 1, 0.3, 1] }}
      // Tabbing into a slid-away header brings it back.
      onFocusCapture={() => setHidden(false)}
      data-hidden={hidden || undefined}
    >
      <div
        className={`mx-auto flex max-w-7xl items-center justify-between px-6 ${reducedMotion ? '' : 'transition-[padding] duration-300'} ${
          scrolled ? 'py-2.5' : 'py-4'
        }`}
      >
        <Link href="/" className="flex items-center" aria-label={`${PRODUCT_NAME} home`}>
          {reducedMotion ? (
            <img src="/brand/logo-header.png" alt={PRODUCT_NAME} width={428} height={86} className="h-9 w-auto mix-blend-screen" />
          ) : (
            <video
              src="/brand/logo-header.mp4"
              poster="/brand/logo-header.png"
              width={428}
              height={86}
              autoPlay
              muted
              playsInline
              aria-hidden="true"
              className="h-9 w-auto mix-blend-screen"
            />
          )}
        </Link>
        <nav className="hidden items-center gap-7 text-sm text-white/60 md:flex" aria-label="Primary navigation">
          <LandingStudioMenu variant="desktop" />
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className={`relative py-1 transition hover:text-white ${active === item.href ? 'text-white' : ''}`}
              aria-current={active === item.href ? 'true' : undefined}
            >
              {item.label}
              {active === item.href && (
                <motion.span
                  layoutId="landing-nav-underline"
                  className="absolute inset-x-0 -bottom-0.5 h-px bg-gradient-to-r from-cyan-400 to-purple-500"
                  transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 32 }}
                />
              )}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <CyberWeekCta label="Cyber Week deal" className="!px-3 !py-1.5 !text-xs md:!px-4 md:!py-2 md:!text-sm" />
          {AuthControls && <AuthControls />}
        </div>
      </div>

      <nav aria-label="Section navigation" className="border-t border-white/10 md:hidden">
        {/* Scrolls sideways when the links are wider than the screen; first:/last: auto margins keep the row centred when it fits. */}
        <ul className="flex items-center gap-6 overflow-x-auto px-6 py-2 text-sm text-white/60 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <li className="shrink-0 whitespace-nowrap first:ml-auto last:mr-auto">
            <LandingStudioMenu variant="mobile" />
          </li>
          {NAV_ITEMS.map((item) => (
            <li key={item.href} className="shrink-0 whitespace-nowrap first:ml-auto last:mr-auto">
              <a
                href={item.href}
                className={`relative block py-1 transition hover:text-white ${active === item.href ? 'text-white' : ''}`}
                aria-current={active === item.href ? 'true' : undefined}
              >
                {item.label}
                {active === item.href && (
                  <motion.span
                    layoutId="landing-nav-underline-mobile"
                    className="absolute inset-x-0 -bottom-0.5 h-px bg-gradient-to-r from-cyan-400 to-purple-500"
                    transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 32 }}
                  />
                )}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div
        ref={barRef}
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-[2px] origin-left scale-x-0 bg-gradient-to-r from-cyan-400 via-sky-400 to-purple-500"
      />
    </motion.header>
  );
}
