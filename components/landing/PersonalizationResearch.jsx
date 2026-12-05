'use client';

import { useEffect } from 'react';
import { gsap } from './fx/gsap';
import { PERSONALIZATION_STATS, PERSONALIZATION_RESEARCH_DISCLOSURE } from './heroConstants';

/**
 * Compact personalization research statistics strip.
 * Four core statistics establishing independent evidence that personalization
 * matters commercially. Uses existing design tokens (dark bg, cyan/purple,
 * rounded cards, gradient text) and respects reduced motion.
 */
export default function PersonalizationResearch() {
  useEffect(() => {
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.from('.research-stat', {
        y: 20,
        opacity: 0,
        duration: 0.8,
        stagger: 0.1,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: '.research-strip',
          start: 'top 85%',
          once: true,
        },
      });
    });
    return () => mm.revert();
  }, []);

  return (
    <section className="border-y border-white/10 bg-[#030303] py-16 md:py-20">
      <div className="mx-auto max-w-7xl px-6">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">
            Research
          </p>
          <h2 className="mt-4 text-3xl font-black tracking-tight md:text-4xl">
            The Numbers Tell the Story: Personalization Matters.
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-white/60">
            Businesses that deliver relevant, personalized marketing have an
            opportunity to improve customer engagement, increase loyalty and
            generate more revenue.
          </p>
        </div>

        {/* Four-column desktop, two-column mobile statistics strip */}
        <div className="research-strip mt-10 grid grid-cols-2 gap-6 md:grid-cols-4">
          {PERSONALIZATION_STATS.map((stat, i) => (
            <div
              key={i}
              className="research-stat rounded-3xl border border-white/10 bg-white/[0.02] p-6 md:p-8 text-center backdrop-blur-sm transition hover:border-white/20"
            >
              <span className="text-3xl font-black tracking-tight text-white md:text-4xl">
                {stat.value}
              </span>
              <p className="mt-3 text-sm leading-6 text-white/60 md:text-base">
                {stat.label}
              </p>
              <a
                href={stat.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-block text-xs text-cyan-400/80 hover:text-cyan-400 underline underline-offset-4"
              >
                Source: {stat.source}
              </a>
            </div>
          ))}
        </div>

        <p className="mt-8 text-xs text-white/40 text-center">
          {PERSONALIZATION_RESEARCH_DISCLOSURE}
        </p>
      </div>
    </section>
  );
}
