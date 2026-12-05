'use client';

import { useEffect } from 'react';
import { gsap } from './fx/gsap';
import {
  CREDIT_FREE_FEATURES,
  CREDIT_FREE_DISCLOSURE,
} from './heroConstants';

/**
 * Credit-free personalization advantage section.
 * Two balanced columns: AI-powered creation (may require credits) vs
 * browser-based personalization (no additional AI generation credits when
 * performed locally without a paid model call).
 */
export default function PersonalizationCostAdvantage() {
  useEffect(() => {
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.from('.cost-column', {
        y: 24,
        opacity: 0,
        duration: 0.8,
        stagger: 0.15,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: '.cost-advantage-section',
          start: 'top 80%',
          once: true,
        },
      });
    });
    return () => mm.revert();
  }, []);

  return (
    <section className="cost-advantage-section border-y border-white/10 bg-[#030303] py-16 md:py-24">
      <div className="mx-auto max-w-7xl px-6">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">
            Credit-free personalization
          </p>
          <h2 className="mt-4 text-3xl font-black tracking-tight md:text-4xl">
            Create More Personalized Content Without Regenerating Everything From Scratch.
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-white/60">
            Use generative AI when you need to create something new. Use SmartVideo
            GO&apos;s supported editing and personalization tools when you need to
            adapt existing content for another business.
          </p>
        </div>

        <div className="cost-grid mt-12 grid grid-cols-1 gap-8 md:grid-cols-2 items-start">

          {/* ── Left: AI-powered creation ── */}
          <div className="cost-column rounded-3xl border border-white/10 bg-white/[0.02] p-6 md:p-8 backdrop-blur-sm">
            <h3 className="text-xl font-bold text-white md:text-2xl flex items-center gap-2">
              <span className="h-1 w-3 rounded bg-cyan-400" aria-hidden="true" />
              AI-powered creation
            </h3>
            <p className="mt-3 text-sm text-white/60">
              May require AI generation credits:
            </p>
            <ul className="mt-4 space-y-2 text-sm text-white/65 list-disc pl-5">
              {CREDIT_FREE_FEATURES.aiPowered.map((feature, i) => (
                <li key={i}>{feature}</li>
              ))}
            </ul>
          </div>

          {/* ── Right: Browser-based personalization ── */}
          <div className="cost-column rounded-3xl border border-white/10 bg-white/[0.02] p-6 md:p-8 backdrop-blur-sm">
            <h3 className="text-xl font-bold text-white md:text-2xl flex items-center gap-2">
              <span className="h-1 w-3 rounded bg-purple-400" aria-hidden="true" />
              Supported browser-based personalization
            </h3>
            <p className="mt-3 text-sm text-white/60">
              Does not require additional AI generation credits when the operation
              is performed locally without a paid model call:
            </p>
            <ul className="mt-4 space-y-2 text-sm text-white/65 list-disc pl-5">
              {CREDIT_FREE_FEATURES.browserBased.map((feature, i) => (
                <li key={i}>{feature}</li>
              ))}
            </ul>
          </div>

        </div>

        <p className="mt-6 text-xs text-white/40 text-center">
          {CREDIT_FREE_DISCLOSURE}
        </p>

        <div className="mt-12 text-center">
          <p className="text-xl font-black tracking-tight text-white md:text-2xl">
            More ways to personalize. Fewer unnecessary AI generation costs.
            Greater potential profit margins.
          </p>
        </div>
      </div>
    </section>
  );
}
