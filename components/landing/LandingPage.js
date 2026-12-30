'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { PRODUCT_NAME, TESTIMONIALS, PRICING, FAQS } from './landingData';
import HeroSection from './HeroSection';
import { FeaturePriceList } from './FeaturePriceList';
import { CyberWeekUrgency } from './CyberWeekUrgency';
import { CyberWeekPricing } from './CyberWeekPricing';
import { CyberWeekBand, CyberWeekBuyNow } from './CyberWeekBand';
import { CyberWeekStickyBar } from './CyberWeekStickyBar';
import { CyberWeekCta, CyberWeekBanner, CyberWeekExitPopup, startCheckout, useCyberWeek } from './CyberWeek';
import { CYBER_WEEK, CYBER_UPGRADES, TOTAL_VALUE, formatPrice } from '@/lib/cyberWeek';
import Reveal from './Reveal';
import LandingNav from './LandingNav';
import TrustStrip from './TrustStrip';
import PersonalizedReelsGallery from './PersonalizedReelsGallery';
import PersonalizedStatsSection from './PersonalizedStatsSection';
import FreeStylesShowcase from './FreeStylesShowcase';
import WorkflowStory from './WorkflowStory';
import StudioFrame from './StudioFrame';
import FaqAccordion from './FaqAccordion';
import TestimonialCarousel from './TestimonialCarousel';
import SmoothScroll from './fx/SmoothScroll';
import ScrollFx from './fx/ScrollFx';
import Magnetic from './fx/Magnetic';
import TiltCard from './fx/TiltCard';
import CountUp from './fx/CountUp';
import DesktopOnly3D from './fx/DesktopOnly3D';
import AmbientGlow from './fx/AmbientGlow';
import NearViewport from './fx/NearViewport';
import CustomCursor from './fx/CustomCursor';
import { gsap, MOTION_OK } from './fx/gsap';
// Direct path, not the barrel: the barrel also re-exports the modal itself.
import { LandingDemoProvider } from './LandingDemoProvider';

const SmartVideoShowcase = dynamic(() => import('./SmartVideoShowcase'), {
  loading: () => (
    <div className="mx-auto max-w-7xl px-6 py-20 text-center">
      <div className="inline-flex h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-cyan-400" />
      <p className="mt-4 text-sm text-white/50">Loading studio showcase…</p>
    </div>
  ),
  ssr: false,
});

function PricingBuyButton({ offer }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const price = offer.active ? formatPrice(CYBER_WEEK.lifetimePrice) : '$299';

  const handleClick = async () => {
    setLoading(true);
    setError(null);
    try {
      await startCheckout(offer.active, 'lifetime');
    } catch (err) {
      setError(err?.message || 'Something went wrong. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div className="mt-8">
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        className="fx-shine inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-400 to-purple-500 px-6 py-4 text-lg font-black text-black shadow-lg shadow-cyan-500/20 transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-70"
      >
        {loading ? (
          <>
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-black/30 border-t-black" />
            Redirecting to checkout…
          </>
        ) : (
          <>
            Buy Pro — {price}
            <span className="text-sm font-semibold text-black/70">Lifetime access</span>
          </>
        )}
      </button>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}

/** A checkmark whose stroke draws in when the list gets `.is-drawn`. */
function FeatureCheck({ delay }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="fx-check mt-0.5 h-4 w-4 shrink-0 text-cyan-300" style={{ '--fx-check-delay': `${delay}ms` }}>
      <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PricingCard({ plan }) {
  const offer = useCyberWeek();
  if (offer.active) return null;
  return <SinglePricingCard plan={plan} />;
}

function SinglePricingCard({ plan }) {
  const listRef = useRef(null);
  const cardRef = useRef(null);
  const priceMatch = /^(\D*)(\d+)(.*)$/.exec(plan.price);
  const offer = useCyberWeek();

  // Stagger the feature list in as the card scrolls into view, then draw each
  // checkmark. Under reduced motion the list and checks simply show.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const mm = gsap.matchMedia();
    mm.add(MOTION_OK, () => {
      gsap.from(list.children, {
        opacity: 0,
        y: 14,
        duration: 0.6,
        ease: 'power3.out',
        stagger: 0.035,
        scrollTrigger: {
          trigger: list,
          start: 'top 88%',
          once: true,
          onEnter: () => list.classList.add('is-drawn'),
        },
      });
      return () => list.classList.remove('is-drawn');
    });
    return () => mm.revert();
  }, []);

  // Coloured spotlight under the cursor (mouse only; CSS keeps it off for touch
  // and reduced motion).
  const onPointerMove = (e) => {
    if (e.pointerType !== 'mouse' || !cardRef.current) return;
    const r = cardRef.current.getBoundingClientRect();
    cardRef.current.style.setProperty('--fx-x', `${e.clientX - r.left}px`);
    cardRef.current.style.setProperty('--fx-y', `${e.clientY - r.top}px`);
  };

  return (
    <TiltCard max={4} className="mx-auto mt-12 max-w-2xl">
    <div ref={cardRef} onPointerMove={onPointerMove} className="fx-price-card landing-card fx-holo-border rounded-3xl p-9 text-center">
      <div className="flex items-center justify-center gap-3">
        <h3 className="text-2xl font-bold text-white">{plan.name}</h3>
        {plan.badge && (
          <span className="rounded-full bg-gradient-to-br from-cyan-400 to-purple-500 px-3 py-1 text-xs font-bold text-black">{plan.badge}</span>
        )}
      </div>
      {offer.active && (
        <p data-testid="cyber-week-pricing" className="mt-4 inline-block rounded-full bg-fuchsia-500/15 px-4 py-1 text-sm font-bold text-fuchsia-200">
          Cyber Week — includes {CYBER_UPGRADES.map((u) => u.name).join(' + ')}
        </p>
      )}
      <CyberWeekUrgency offer={offer} className="mt-5 text-left" />
      <div className="mt-5 text-5xl font-black text-white">
        {offer.active ? (
          <>
            {formatPrice(CYBER_WEEK.lifetimePrice)}{' '}
            <span className="block text-base font-semibold text-white/50">
              Total value <s className="text-white/60">{formatPrice(TOTAL_VALUE)}/yr</s>
            </span>
          </>
        ) : priceMatch ? (
          <CountUp prefix={priceMatch[1]} value={Number(priceMatch[2])} suffix={priceMatch[3]} />
        ) : (
          plan.price
        )}
      </div>
      <p className="mt-4 text-base leading-7 text-white/55">{plan.description}</p>
      <ul ref={listRef} className="mt-8 grid grid-cols-2 gap-x-6 gap-y-3 text-left text-sm text-white/65 sm:grid-cols-3">
        {plan.features.map((f, i) => (
          <li key={f} className="flex gap-3"><FeatureCheck delay={250 + Math.min(i, 20) * 45} />{f}</li>
        ))}
      </ul>
      <PricingBuyButton offer={offer} />
      <p className="mt-4 text-xs text-white/40">
        One-time payment. No subscriptions. 30-day money-back guarantee.
      </p>
    </div>
    </TiltCard>
  );
}

/** Every feature with its price, shown while the Cyber Week offer is live. */
function CyberWeekFeatureList() {
  const offer = useCyberWeek();
  if (!offer.active) return null;
  return (
    <div id="cyber-week-features" className="mx-auto mt-14 max-w-5xl scroll-mt-28">
      <h3 className="text-center text-2xl font-black text-white md:text-3xl">Everything in SmartVideo GO, feature by feature</h3>
      <p className="mx-auto mt-3 max-w-2xl text-center text-white/55">
        Every studio and upgrade is included with the Cyber Week plans. Here is what each does and what it is worth on its own.
      </p>      <div className="mt-8">
        <FeaturePriceList />
      </div>
    </div>
  );
}

export default function LandingPage({ FullStudio, AuthControls, outcomes }) {
  return (
    <SmoothScroll>
    <ScrollFx />
    <CustomCursor />
    {/* overflow-x-clip (not overflow-hidden) so the sticky header keeps sticking. */}
    <main data-pz-scope="landing" className="relative min-h-screen overflow-x-clip bg-black text-white">
      <div className="landing-noise" aria-hidden="true" />
      <div className="absolute inset-0 -z-10" style={{background:'radial-gradient(circle at top,rgba(34,211,238,0.12),transparent 28%),radial-gradient(circle at 80% 10%,rgba(168,85,247,0.10),transparent 30%),#050505'}} />

      <CyberWeekBanner />

      {/* ── Nav ── */}
      <LandingNav AuthControls={AuthControls} />

      {/* ── Hero ── */}
      <HeroSection />

      {/* ── Social proof strip ── */}
      <TrustStrip />
      <CyberWeekBand id="after-trust" />

      {/* ── Sourced personalized video stats, one clip per figure ── */}
      <PersonalizedStatsSection />

      {/* ── Before/after: landing demos personalized for sample businesses ── */}
      <PersonalizedReelsGallery />
      <CyberWeekBand id="after-reels" />
      <FreeStylesShowcase />

      {/* ── SmartVideo GO AI video showcase ── */}
      <LandingDemoProvider>
        <SmartVideoShowcase />
      </LandingDemoProvider>

      {/* ── Full studio ── */}
      <section id="studio" className="border-y border-white/10 bg-[#030303]">
        <div className="mx-auto max-w-7xl px-6 pt-16">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">Full studio</p>
            <h2 className="mt-4 text-4xl font-black tracking-tight md:text-5xl">Every feature, live on this page.</h2>
            <p className="mt-5 text-lg leading-8 text-white/60">
              The complete studio — switch between any tool, generate with your key, and explore every function without leaving the landing page.
            </p>
            <CyberWeekBuyNow className="mt-6 inline-block" />
          </div>
        </div>
        {/* The studio is a whole app: load and start it only when the visitor
            nears it (or jumps to it), not during the page's first load.
            FullStudio is a dynamic import (LandingPageClient.js); a static
            import here used to pull the entire studio into the landing bundle. */}
        <NearViewport placeholderClassName="min-h-[900px]">
          {FullStudio && (
            <StudioFrame>
              <FullStudio embedded initialTab="image" demoMode />
            </StudioFrame>
          )}
        </NearViewport>
      </section>
      <CyberWeekBand id="after-studio" />

      {/* ── Workflow ── */}
      {/* Wrapper: ScrollTrigger pins inside it, so siblings added later keep a valid DOM position. */}
      <div><WorkflowStory /></div>
      <CyberWeekBand id="after-workflow" />

      {outcomes}

      {/* ── Pricing ── */}
      <section id="pricing" className="scroll-mt-24 mx-auto max-w-7xl px-6 py-24">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">Pricing</p>
          <h2 className="mt-4 text-4xl font-black tracking-tight md:text-5xl">Every studio. Every upgrade. Start today.</h2>
        </div>
        <CyberWeekPricing />
        {PRICING.map((plan) => (
          <PricingCard key={plan.name} plan={plan} />
        ))}
        <CyberWeekFeatureList />
      </section>

      {/* ── Testimonials ── */}
      <section className="mx-auto max-w-7xl px-6 py-24">
        <Reveal>
          <TestimonialCarousel testimonials={TESTIMONIALS} />
        </Reveal>
        <div className="mt-10 text-center"><CyberWeekBuyNow /></div>
      </section>

      <CyberWeekBand id="before-faq" />

      {/* ── FAQ ── */}
      <section id="faq" className="mx-auto max-w-4xl px-6 py-24">
        <h2 className="text-center text-4xl font-black tracking-tight md:text-5xl">Questions before you launch?</h2>
        <FaqAccordion faqs={FAQS} />
      </section>

      <CyberWeekBand id="after-faq" />

      {/* ── Final CTA ── */}
      <section className="relative isolate overflow-hidden border-y border-white/10 bg-white/[0.02]">
        <DesktopOnly3D scene="particles" className="-z-10" />
        <AmbientGlow variant="cta" className="-z-10" />
        <div className="mx-auto max-w-4xl px-6 py-20 text-center">
          <h2 className="text-4xl font-black tracking-tight md:text-5xl">Make the first demo feel like the full product.</h2>
          <Reveal delay={100}>
            <p className="mt-5 text-lg leading-8 text-white/60">Visitors should understand the platform, try a feature, and know exactly where to go next.</p>
          </Reveal>
          <Reveal delay={200} className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
            <Magnetic>
              <CyberWeekCta className="w-full sm:w-auto" label={`Claim Cyber Week — ${formatPrice(CYBER_WEEK.lifetimePrice)} lifetime`} />
            </Magnetic>
            <Magnetic>
              <a href="#studio" className="fx-shine w-full rounded-full bg-white px-6 py-3 text-sm font-bold text-black transition hover:bg-white/90 sm:w-auto">Try the studio</a>
            </Magnetic>
            <Magnetic>
              <a href="#studio" className="w-full rounded-full border border-white/10 bg-transparent px-6 py-3 text-sm font-bold text-white transition hover:bg-white/[0.08] sm:w-auto">Open full studio</a>
            </Magnetic>
          </Reveal>
        </div>
      </section>

      {/* ── Footer ── */}
      <div className="px-6 pb-2 text-center"><CyberWeekBuyNow /></div>
      <footer className="mx-auto max-w-7xl px-6 py-10 pb-24 text-sm text-white/40">
        <Reveal rootMargin="0px" className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>{PRODUCT_NAME} — premium AI image, video, and campaign studio. Made with SmartVideo GO AI</div>
          <div className="flex gap-5">
            <a href="#studio" className="hover:text-white">Studio</a>
            <a href="#faq" className="hover:text-white">FAQ</a>
            <Link href="/outcomes" className="hover:text-white">Outcomes</Link>
            <Link href="/studios" className="hover:text-white">Studio guides</Link>
            <Link href="/terms" className="hover:text-white">Terms</Link>
            <Link href="/privacy" className="hover:text-white">Privacy</Link>
            <Link href="/support" className="hover:text-white">Support</Link>
          </div>
        </Reveal>
      </footer>
      <CyberWeekExitPopup />
      <CyberWeekStickyBar />
    </main>
    </SmoothScroll>
  );
}
