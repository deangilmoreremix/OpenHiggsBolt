'use client';
import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import LazyVideo from './LazyVideo';
import Reveal from './Reveal';
import TiltCard from './fx/TiltCard';
import { gsap, MOTION_OK } from './fx/gsap';
import { STUDIO_TOUR, formatDemoLength } from '@/data/studioDemos';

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
 * The player plays the full studio tour; the chips jump it to a chapter.
 * - GSAP ScrollTrigger: the media frame scales up with a little parallax.
 * - Motion: the frame tilts toward the cursor; workflow cards lift on hover.
 */
export default function InteractiveStudioSection() {
  const demo = STUDIO_TOUR;
  const studioCount = demo.studios;
  const reducedMotion = useReducedMotion();
  const frameRef = useRef<HTMLDivElement>(null);
  // The tour has an AI-generated voiceover. Players start muted (browsers block sound autoplay), so offer a toggle.
  const [soundOn, setSoundOn] = useState(false);
  const toggleSound = () => {
    const v = frameRef.current?.querySelector('video');
    if (!v) return;
    v.muted = soundOn;
    setSoundOn(!soundOn);
  };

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
    if (!frame) return;
    const mm = gsap.matchMedia();

    mm.add(MOTION_OK, () => {
      gsap.fromTo(
        frame,
        { scale: 0.92, y: 40 },
        { scale: 1, y: 0, ease: 'none', scrollTrigger: { trigger: frame, start: 'top bottom', end: 'center center', scrub: 0.6 } },
      );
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
            <div ref={frameRef} className="demo-stage landing-frame relative overflow-hidden p-3">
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
              <div className="absolute inset-x-5 top-5 flex flex-wrap gap-2">
                {CHAPTERS.map((chapter, index) => (
                  <button
                    key={chapter.title}
                    type="button"
                    onClick={() => seekToChapter(index)}
                    aria-label={`Play the ${chapter.title} chapter of the tour`}
                    className="glass-panel rounded-full px-3 py-1.5 text-xs font-semibold text-white/90 transition-colors hover:text-cyan-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300"
                  >
                    {chapter.title}
                    <span className="ml-1.5 text-white/50">{chapter.count}</span>
                  </button>
                ))}
              </div>

              {/* Caption */}
              <div className="pointer-events-none absolute inset-x-5 bottom-5 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/55 px-4 py-3 backdrop-blur">
                <span className="text-xs text-white/60">
                  Full studio tour · {studioCount} studios · {formatDemoLength(demo.seconds)} · AI-generated voiceover
                </span>
                <button
                  type="button"
                  onClick={toggleSound}
                  aria-pressed={soundOn}
                  aria-label={soundOn ? 'Mute the tour narration' : 'Turn on the tour narration'}
                  className="pointer-events-auto shrink-0 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-white/90 transition-colors hover:text-cyan-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300"
                >
                  {soundOn ? 'Sound on' : 'Sound off'}
                </button>
              </div>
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
