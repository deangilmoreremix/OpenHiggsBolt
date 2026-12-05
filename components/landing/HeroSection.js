'use client';

import { useLayoutEffect, useRef } from 'react';
import Image from 'next/image';
import AnimatedHeadline from './AnimatedHeadline';
import AnimatedLine from './AnimatedLine';
import DesktopOnly3D from './fx/DesktopOnly3D';
import { gsap, SplitText, MOTION_OK, DESKTOP_MOTION } from './fx/gsap';
import PersonalizationResearch from './PersonalizationResearch.jsx';
import {
  HERO_ANIMATED_CREATION_TYPES,
  HERO_AUDIENCE_PHRASES,
  HERO_BUSINESS_TYPE_PHRASES,
  HERO_WORKFLOW_STEPS,
  HERO_CREATION_PHRASE_INTERVAL_MS,
  HERO_AUDIENCE_PHRASE_INTERVAL_MS,
  HERO_BUSINESS_TYPE_PHRASE_INTERVAL_MS,
  HERO_PHRASE_TRANSITION_MS,
} from './heroConstants';

// Runs before paint on the client; falls back to a no-op during SSR.
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : () => {};

/**
 * Hero. Enhanced opening sequence for the SmartVideo GO AI business opportunity:
 * - New announcement pill: THE NEXT BIG BUSINESS OPPORTUNITY IN AI
 * - New main headline focused on AI personalization as the commercial opportunity
 * - New supporting explanation of the business problem
 * - Existing animated creation types (9 original + 6 new)
 * - Enhanced animated audience/business statement
 * - Compact personalization research strip
 * - Existing hero-converge business transformation video (preserved)
 * - Enhanced business transformation introduction text
 * - Enhanced workflow with commercial explanations
 *
 * All existing GSAP SplitText, entrance animations, 3D effects, orbs and
 * responsive behavior are preserved.
 */
export default function HeroSection() {
  const rootRef = useRef(null);
  const contentRef = useRef(null);
  const headlineRef = useRef(null);

  useIsoLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const mm = gsap.matchMedia();

    mm.add(MOTION_OK, () => {
      root.classList.remove('hero-pending');
      const headline = headlineRef.current;
      headline.classList.remove('landing-gradient-text');
      const split = SplitText.create(headline, {
        type: 'lines',
        mask: 'lines',
        linesClass: 'landing-gradient-text',
      });

      const tl = gsap.timeline({
        defaults: { ease: 'expo.out' },
        onComplete: () => {
          split.revert();
          headline.classList.add('landing-gradient-text');
        },
      });
      tl.from(root.querySelector('[data-hero-pill]'), { y: 16, opacity: 0, duration: 0.9 })
        .from(split.lines, { yPercent: 115, duration: 1.3, stagger: 0.12 }, '<0.1')
        .from(root.querySelector('[data-hero-rotator]'), { yPercent: 40, opacity: 0, filter: 'blur(10px)', duration: 1.2 }, '<0.35')
        .from(root.querySelectorAll('[data-hero-reveal]'), { y: 26, opacity: 0, duration: 1, stagger: 0.08, ease: 'power3.out' }, '<0.25')
        .from(root.querySelectorAll('[data-hero-step]'), { y: 12, opacity: 0, scale: 0.9, duration: 0.6, stagger: 0.05, ease: 'back.out(2)' }, '<0.3');

      return () => {
        tl.kill();
        split.revert();
        headline.classList.add('landing-gradient-text');
      };
    });

    mm.add(DESKTOP_MOTION, () => {
      gsap.to(contentRef.current, {
        yPercent: -12,
        opacity: 0.25,
        scale: 0.97,
        ease: 'none',
        scrollTrigger: { trigger: root, start: 'top top', end: 'bottom top', scrub: true },
      });
    });

    // Reduced motion: show everything immediately.
    mm.add('(prefers-reduced-motion: reduce)', () => {
      root.classList.remove('hero-pending');
    });

    return () => mm.revert();
  }, []);

  return (
    <section ref={rootRef} className="hero-pending relative isolate mx-auto max-w-7xl px-6 pb-20 pt-20 md:pb-32 md:pt-28">
      <div className="landing-orb" style={{ left: '-6rem', top: '6rem', height: '18rem', width: '18rem', background: '#22d3ee' }} aria-hidden="true" />
      <div className="landing-orb" style={{ right: 0, top: '10rem', height: '24rem', width: '24rem', background: '#a855f7' }} aria-hidden="true" />
      <DesktopOnly3D scene="hero" fullBleed className="-z-10 opacity-90 [mask-image:radial-gradient(ellipse_40%_50%_at_50%_42%,rgba(0,0,0,0.15)_30%,black_85%)]" />

      <div ref={contentRef} className="relative mx-auto max-w-4xl text-center">
        {/* Enhanced announcement pill */}
        <p data-hero-pill className="mb-5 inline-flex rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-cyan-200">
          THE NEXT BIG BUSINESS OPPORTUNITY IN AI
        </p>

        {/* New main headline focused on AI personalization */}
        <h1 className="mx-auto max-w-4xl text-5xl font-black tracking-tight md:text-7xl lg:text-8xl">
          <span ref={headlineRef} className="landing-gradient-text" style={{ textWrap: 'balance' }}>
            Creating AI Content Is No Longer the Biggest Challenge.
            <br />
            <span className="block text-cyan-200">Personalizing It for Businesses</span>
            <span className="block text-purple-300">Is Where the Real Opportunity Is.</span>
          </span>
          <br className="hidden sm:inline" />
          <span data-hero-rotator className="mt-2 inline-block">
            <AnimatedHeadline
              phrases={HERO_ANIMATED_CREATION_TYPES}
              interval={HERO_CREATION_PHRASE_INTERVAL_MS}
              transition={HERO_PHRASE_TRANSITION_MS}
              className="text-5xl md:text-7xl lg:text-8xl"
            />
          </span>
        </h1>

        {/* New supporting explanation of the business problem */}
        <p data-hero-reveal className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-white/65 md:text-xl" style={{ textWrap: 'balance' }}>
          Businesses don&apos;t need another generic AI video. They need videos,
          images, advertisements and marketing campaigns featuring their own
          products, services, people, branding and offers — content designed to
          attract customers, generate leads and drive sales.
          <br />
          SmartVideo GO makes it possible to turn AI-generated content into
          personalized marketing campaigns built specifically for individual
          businesses.
        </p>

        {/* Enhanced animated audience and business statement */}
        {/* min-height reserves two lines so the rotating words don't shift the page */}
        <div data-hero-reveal className="mt-4 min-h-[3.5rem]">
          <AnimatedLine
            text="SmartVideo GO gives [ANIMATED] an entire AI-powered content production system to create and deliver personalized marketing campaigns for [ANIMATED]."
            words={[
              { phrases: HERO_AUDIENCE_PHRASES, interval: HERO_AUDIENCE_PHRASE_INTERVAL_MS },
              { phrases: HERO_BUSINESS_TYPE_PHRASES, interval: HERO_BUSINESS_TYPE_PHRASE_INTERVAL_MS },
            ]}
            interval={3000}
            transition={HERO_PHRASE_TRANSITION_MS}
            className="text-lg font-semibold text-white md:text-xl"
          />
        </div>

        {/* Closing statement below the animated audience/business line */}
        <div data-hero-reveal className="mt-4 max-w-2xl mx-auto text-center">
          <p className="text-base leading-7 text-white/60 md:text-lg">
            Create content businesses can actually use. Deliver measurable
            marketing value. Build recurring business opportunities.
          </p>
        </div>

        {/* Compact personalization research strip */}
        <PersonalizationResearch />
      </div>

      {/* Breaks out of the text column so the video's labels read at full size */}
      <div data-hero-reveal className="relative mx-auto mt-10 max-w-6xl overflow-hidden rounded-3xl border border-white/10 bg-black shadow-2xl shadow-purple-500/10">
        <video
          className="block aspect-video w-full motion-reduce:hidden"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          poster="/landing/hero-converge-poster.jpg"
          aria-label="SmartVideo GO pulls a business's branding, photos, products, services, people and offers into personalized videos, ads, graphics, viral campaigns and 20+ AI Studios"
        >
          <source src="/landing/hero-converge.mp4" type="video/mp4" />
        </video>
        <Image
          className="hidden aspect-video w-full motion-reduce:block"
          src="/landing/hero-converge-poster.jpg"
          width={1600}
          height={900}
          alt="SmartVideo GO turns a business's assets into personalized videos, ads, graphics, viral campaigns and 20+ AI Studios"
        />
      </div>

      <div className="mx-auto max-w-4xl text-center">
        {/* Enhanced business transformation introduction */}
        <div data-hero-reveal className="mx-auto mt-6 max-w-2xl space-y-3 text-center text-base leading-7 text-white/60">
          <h3 className="text-lg font-bold text-white md:text-xl">From Any Business Website to an Entire Personalized Marketing Campaign</h3>
          <p>
            Enter a business website or discover a business. SmartVideo GO helps
            you find its available branding, photos, products, services, people
            and offers — and turn those assets into personalized creative
            content.
          </p>
        </div>

        <div data-hero-reveal className="mx-auto mt-8 max-w-2xl space-y-3 text-center text-base leading-7 text-white/60">
          <p>Enter a website — or discover a business.</p>
          <p>
            SmartVideo GO can find the business&apos;s:{' '}
            <span className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-cyan-200">
              <span>Branding</span>
              <span aria-hidden="true" className="text-white/25">•</span>
              <span>Photos</span>
              <span aria-hidden="true" className="text-white/25">•</span>
              <span>Products</span>
              <span aria-hidden="true" className="text-white/25">•</span>
              <span>Services</span>
              <span aria-hidden="true" className="text-white/25">•</span>
              <span>People</span>
              <span aria-hidden="true" className="text-white/25">•</span>
              <span>Offers</span>
            </span>
          </p>
          <p>Clean up their assets, personalize their content, and turn everything into videos, ads, graphics and social media content using 20+ AI Studios.</p>
        </div>

        {/* Enhanced workflow with commercial explanations */}
        <div data-hero-reveal className="mx-auto mt-10 max-w-4xl">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-white/35">Workflow</p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-sm font-semibold text-white/75">
            {HERO_WORKFLOW_STEPS.map((step, i) => (
              <span key={step} data-hero-step className="flex items-center gap-3">
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1">{step}</span>
                {i < HERO_WORKFLOW_STEPS.length - 1 && (
                  <span aria-hidden="true" className="hidden text-white/25 sm:inline">
                    →
                  </span>
                )}
              </span>
            ))}
          </div>
          <p className="mt-6 text-xl font-black tracking-tight text-white md:text-2xl">
            Find the business. Discover its assets. Personalize its content.
            Create its next marketing campaign.
          </p>
        </div>
      </div>
    </section>
  );
}
