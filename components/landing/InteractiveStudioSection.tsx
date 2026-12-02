'use client';
import { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import LazyVideo from './LazyVideo';
import Reveal from './Reveal';
import TiltCard from './fx/TiltCard';
import { gsap, MOTION_OK } from './fx/gsap';
import { STUDIO_TOUR } from '@/data/studioDemos';

// The tour's four chapters, shown as chips on the player. Clicking one jumps the video to that chapter.
const CHAPTERS = STUDIO_TOUR.chapters;

const WORKFLOW = [
  { label: 'Generate', hint: 'Prompt to a finished clip' },
  { label: 'Animate', hint: 'Add motion to stills' },
  { label: 'Edit', hint: 'Trim, mask, restyle' },
  { label: 'Upscale', hint: '4K without the wait' },
  { label: 'Publish', hint: 'Ship to every channel' },
];

function IconDot() {
  return (
    <span className="mt-1 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-gradient-to-br from-cyan-400 to-purple-500 text-[10px] font-black text-black">
      ✓
    </span>
  );
}

/**
 * Enhancements (content unchanged):
 * - GSAP timeline: a virtual cursor glides between the interaction chips and
 *   "presses" each one in turn, so the frame reads like a live product demo.
 *   It only runs while the section is on screen.
 * - GSAP ScrollTrigger: the media frame scales up with a little parallax.
 * - Motion: the frame tilts toward the cursor; workflow cards lift on hover.
 */
export default function InteractiveStudioSection() {
  const demo = STUDIO_TOUR;
  const studioCount = demo.studios;
  const reducedMotion = useReducedMotion();
  const frameRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLSpanElement>(null);

  // Jump the tour video to a chapter and play it. The video attaches its source lazily, so do that first.
  const seekToChapter = (index: number) => {
    const v = frameRef.current?.querySelector('video');
    if (!v) return;
    const start = CHAPTERS[index].startSec;
    const go = () => {
      v.currentTime = start;
      void v.play().catch(() => {});
    };
    if (!v.getAttribute('src')) v.setAttribute('src', demo.videoSrc);
    if (v.readyState >= 1) go();
    else {
      v.addEventListener('loadedmetadata', go, { once: true });
      v.load();
    }
  };

  useEffect(() => {
    const frame = frameRef.current;
    const cursor = cursorRef.current;
    if (!frame || !cursor) return;
    const mm = gsap.matchMedia();

    mm.add(MOTION_OK, () => {
      const chips = Array.from(frame.querySelectorAll<HTMLElement>('[data-chip]'));
      // Layout offsets (not bounding rects) so the frame's own scale/tilt
      // transforms don't skew where the cursor lands.
      const centre = (el: HTMLElement) => {
        let x = el.offsetWidth / 2;
        let y = el.offsetHeight / 2;
        for (let n: HTMLElement | null = el; n && n !== frame; n = n.offsetParent as HTMLElement | null) {
          x += n.offsetLeft;
          y += n.offsetTop;
        }
        return { x, y };
      };

      const tl = gsap.timeline({ repeat: -1, paused: true, defaults: { ease: 'power3.inOut' } });
      gsap.set(cursor, { x: frame.clientWidth / 2, y: frame.clientHeight / 2, opacity: 0 });
      tl.to(cursor, { opacity: 1, duration: 0.3 });
      [...chips, frame.querySelector<HTMLElement>('[data-generate]')].forEach((chip) => {
        if (!chip) return;
        tl.to(cursor, { x: () => centre(chip).x, y: () => centre(chip).y, duration: 0.9 })
          .to(cursor, { scale: 0.8, duration: 0.12, yoyo: true, repeat: 1 })
          .to(
            chip,
            {
              scale: 1.12,
              boxShadow: '0 0 0 1px rgba(34,211,238,0.7), 0 0 24px rgba(34,211,238,0.45)',
              duration: 0.25,
              yoyo: true,
              repeat: 1,
              repeatDelay: 0.35,
            },
            '<',
          );
      });
      tl.to(cursor, { opacity: 0, duration: 0.4 }, '+=0.3');

      const play = gsap.to({}, {
        scrollTrigger: {
          trigger: frame,
          start: 'top 80%',
          end: 'bottom 20%',
          onToggle: (self) => (self.isActive ? tl.play() : tl.pause()),
          invalidateOnRefresh: true,
          onRefresh: () => tl.invalidate(),
        },
      });

      gsap.fromTo(
        frame,
        { scale: 0.92, y: 40 },
        { scale: 1, y: 0, ease: 'none', scrollTrigger: { trigger: frame, start: 'top bottom', end: 'center center', scrub: 0.6 } },
      );

      return () => {
        tl.kill();
        play.kill();
      };
    });

    return () => mm.revert();
  }, []);

  return (
    <section className="relative border-y border-white/10 bg-[#030303] py-24">
      <div className="mx-auto max-w-7xl px-6">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">
            One platform
          </p>
          <h2 className="mt-4 text-4xl font-black tracking-tight md:text-5xl">
            One Creative Platform.
            <br />
            <span className="landing-gradient-text">Every AI Workflow.</span>
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-white/60">
            Every interaction you expect from a modern creative tool — loading, hover, click,
            scroll, drag, carousel, generate, edit, and publish — wired into a single studio.
          </p>
        </div>

        <div className="mt-14 grid items-center gap-10 lg:grid-cols-[1.1fr_1fr]">
          {/* Media frame with synchronized product-UI chips */}
          <Reveal className="relative">
            <TiltCard max={5}>
            <div ref={frameRef} className="demo-stage relative overflow-hidden p-3">
              <LazyVideo
                src={demo.videoSrc}
                poster={demo.posterSrc}
                label="SmartVideo GO full studio tour"
                hoverPlay
                toggleOnClick
                className="aspect-video w-full rounded-2xl"
                videoClassName="rounded-2xl"
              />

              {/* Chapter chips: jump the tour to Create / Edit & transform / Automate / Grow & publish */}
              {[CHAPTERS.slice(0, 2), CHAPTERS.slice(2)].map((group, g) => (
                <div
                  key={g}
                  className={`absolute top-5 flex flex-wrap gap-2 ${g === 0 ? 'left-5' : 'right-5 justify-end'}`}
                >
                  {group.map((chapter, i) => {
                    const index = g * 2 + i;
                    return (
                      <button
                        key={chapter.title}
                        type="button"
                        data-chip
                        onClick={() => seekToChapter(index)}
                        aria-label={`Play the ${chapter.title} chapter of the tour`}
                        className="glass-panel rounded-full px-3 py-1.5 text-xs font-semibold text-white/90 transition-colors hover:text-cyan-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300"
                      >
                        {chapter.title}
                        <span className="ml-1.5 text-white/50">{chapter.count}</span>
                      </button>
                    );
                  })}
                </div>
              ))}

              {/* Faux product bar */}
              <div className="pointer-events-none absolute inset-x-5 bottom-5 flex items-center justify-between rounded-2xl border border-white/10 bg-black/55 px-4 py-3 backdrop-blur">
                <span className="text-xs text-white/60">Full studio tour · {studioCount} studios</span>
                <span data-generate className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-cyan-400 to-purple-500 px-3 py-1.5 text-xs font-bold text-black">
                  Generate ▸
                </span>
              </div>

              {/* Virtual cursor driven by the GSAP timeline */}
              <span
                ref={cursorRef}
                aria-hidden="true"
                className="pointer-events-none absolute left-0 top-0 z-10 -ml-1 -mt-1 opacity-0 drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]"
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                  <path d="M4 3l7.5 18 2.4-7.1L21 11.5 4 3z" fill="white" stroke="black" strokeWidth="1.2" strokeLinejoin="round" />
                </svg>
              </span>
            </div>
            </TiltCard>
          </Reveal>

          {/* Workflow capability list */}
          <div className="grid gap-3 sm:grid-cols-2">
            {WORKFLOW.map((w, i) => (
              <Reveal key={w.label} delay={i * 80}>
                <motion.div
                  whileHover={reducedMotion ? undefined : { y: -4, scale: 1.02 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                  className="glass-panel flex h-full items-start gap-3 rounded-2xl p-4 transition-colors hover:border-cyan-400/30"
                >
                  <IconDot />
                  <div>
                    <div className="font-bold text-white">{w.label}</div>
                    <div className="mt-0.5 text-sm text-white/55">{w.hint}</div>
                  </div>
                </motion.div>
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
