'use client';

import { useEffect } from 'react';
import { gsap } from './fx/gsap';
import LazyVideo from './LazyVideo';

/**
 * Compact visual comparison: generic AI video vs business-personalized video.
 * Uses two existing matched demo videos from the library:
 *  - Left: luxury-perfume-commercial (generic AI content, no business identity)
 *  - Right: yellow-sunglasses-in-a-black-studio (same product-commercial form,
 *    but with business-specific branding "SHIOBA LENS")
 *
 * Videos are lazy-loaded via LazyVideo — nothing loads until the section is in view.
 * Respects reduced motion and preserves existing playback/audio controls.
 */
export default function BusinessPersonalizationComparison() {
  useEffect(() => {
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.from('.comparison-side', {
        y: 24,
        opacity: 0,
        duration: 0.8,
        stagger: 0.15,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: '.comparison-section',
          start: 'top 80%',
          once: true,
        },
      });
    });
    return () => mm.revert();
  }, []);

  return (
    <section className="comparison-section border-y border-white/10 bg-[#030303] py-16 md:py-24">
      <div className="mx-auto max-w-7xl px-6">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">
            The difference that creates business value
          </p>
          <h2 className="mt-4 text-3xl font-black tracking-tight md:text-4xl">
            The Same Video. A Completely Different Business Opportunity.
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-white/60">
            An AI video can look incredible. But until it features the products,
            services, people, branding and offers of a particular business, it may
            not give customers a compelling reason to choose that business.
          </p>
        </div>

        <div className="comparison-wrap mt-12 grid grid-cols-1 gap-8 md:grid-cols-2 items-start">
          {/* ── Left: Generic AI video ── */}
          <div className="comparison-side flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <span className="h-1 w-3 rounded bg-cyan-400" aria-hidden="true" />
              <span className="text-xs font-semibold uppercase tracking-wider text-white/50">Generic AI video</span>
            </div>
            <LazyVideo
              src="/media/minimax-h3/videos/luxury-perfume-commercial.webm"
              poster="/media/minimax-h3/previews/luxury-perfume-commercial.svg"
              label="Generic AI-generated luxury perfume commercial with no specific business identity"
              className="aspect-video w-full rounded-2xl border border-white/10 bg-black"
              hoverPlay
              preload="metadata"
            />
            <div className="space-y-2 text-sm text-white/65">
              <p>• Generic products or visuals</p>
              <p>• Generic people or environments</p>
              <p>• No specific business identity</p>
              <p>• No specific business offer</p>
              <p>• Limited relevance to an individual business</p>
            </div>
            <p className="mt-2 text-sm font-medium text-white/90 italic">
              “Impressive content. But whose business is it promoting?”
            </p>
          </div>

          {/* ── Right: Personalized business video ── */}
          <div className="comparison-side flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <span className="h-1 w-3 rounded bg-purple-400" aria-hidden="true" />
              <span className="text-xs font-semibold uppercase tracking-wider text-white/50">Personalized business video</span>
            </div>
            <LazyVideo
              src="/media/minimax-h3/videos/yellow-sunglasses-in-a-black-studio.webm"
              poster="/media/minimax-h3/previews/yellow-sunglasses-in-a-black-studio.svg"
              label="Product commercial featuring business-specific branding SHIOBA LENS"
              className="aspect-video w-full rounded-2xl border border-white/10 bg-black"
              hoverPlay
              preload="metadata"
            />
            <div className="space-y-2 text-sm text-white/65">
              <p>• Business-specific products and services</p>
              <p>• Recognizable logo and branding</p>
              <p>• Relevant business photos and imagery</p>
              <p>• Business-specific headlines and messaging</p>
              <p>• Relevant offers and calls to action</p>
            </div>
            <p className="mt-2 text-sm font-medium text-white/90 italic">
              “Marketing content built around a real business objective.”
            </p>
          </div>
        </div>

        <div className="mt-12 border-t border-white/10 pt-8">
          <p className="text-center text-base font-bold text-white md:text-xl">
            Don’t just create content that gets attention. Create content that
            gives customers a reason to act.
          </p>
        </div>
      </div>
    </section>
  );
}
