'use client';

import { useEffect } from 'react';
import { gsap } from './fx/gsap';
import {
  BUSINESS_ROI_EXAMPLE,
  CREATOR_REVENUE_EXAMPLES,
  CREATOR_REVENUE_DISCLOSURE,
} from './heroConstants';

/**
 * Business ROI and creator revenue opportunities section.
 * Two columns: business value (left) and creator/agency revenue (right).
 * All financial figures are clearly marked as hypothetical/illustrative.
 */
export default function BusinessROISection() {
  useEffect(() => {
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.from('.roi-column', {
        y: 24,
        opacity: 0,
        duration: 0.8,
        stagger: 0.15,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: '.roi-section',
          start: 'top 80%',
          once: true,
        },
      });
    });
    return () => mm.revert();
  }, []);

  return (
    <section className="roi-section border-y border-white/10 bg-[#030303] py-16 md:py-24">
      <div className="mx-auto max-w-7xl px-6">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">
            Financial opportunity
          </p>
          <h2 className="mt-4 text-3xl font-black tracking-tight md:text-4xl">
            More Value for the Business. More Opportunity for You.
          </h2>
        </div>

        <div className="roi-grid mt-12 grid grid-cols-1 gap-10 md:grid-cols-2 items-start">

          {/* ── Left: Business ROI ── */}
          <div className="roi-column rounded-3xl border border-white/10 bg-white/[0.02] p-6 md:p-8 backdrop-blur-sm">
            <h3 className="text-xl font-bold text-white md:text-2xl">
              Help Businesses Turn Content Into Customers
            </h3>
            <p className="mt-3 text-sm text-white/60">
              Personalized marketing campaigns can be designed to support:
            </p>
            <ul className="mt-4 space-y-2 text-sm text-white/65 list-disc pl-5">
              <li>Stronger brand recognition</li>
              <li>Customer engagement</li>
              <li>Qualified leads</li>
              <li>Website visits</li>
              <li>Phone calls</li>
              <li>Appointment bookings</li>
              <li>Product purchases</li>
              <li>Repeat sales</li>
            </ul>

            <div className="mt-8 rounded-2xl border border-cyan-500/20 bg-cyan-500/[0.04] p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
                Illustrative example
              </p>
              <p className="mt-1 text-lg font-bold text-white">Restaurant campaign</p>
              <ul className="mt-3 space-y-1 text-sm text-white/65 list-disc pl-5">
                <li>100 additional table bookings</li>
                <li>$60 average table spend</li>
                <li>$6,000 additional gross sales</li>
              </ul>
              <p className="mt-3 text-xs text-white/40 italic">
                {BUSINESS_ROI_EXAMPLE.disclosure}
              </p>
            </div>
          </div>

          {/* ── Right: Creator and agency revenue ── */}
          <div className="roi-column rounded-3xl border border-white/10 bg-white/[0.02] p-6 md:p-8 backdrop-blur-sm">
            <h3 className="text-xl font-bold text-white md:text-2xl">
              Turn Personalized Content Into a Recurring Service
            </h3>
            <p className="mt-3 text-sm text-white/60">
              Services a creator or agency could sell:
            </p>
            <ul className="mt-4 space-y-2 text-sm text-white/65 list-disc pl-5">
              <li>Personalized business videos</li>
              <li>Branded video advertisements</li>
              <li>Monthly social media campaigns</li>
              <li>Personalized product videos</li>
              <li>Business service promotions</li>
              <li>Viral marketing campaigns</li>
              <li>Recurring creative content packages</li>
            </ul>

            <div className="mt-8 rounded-2xl border border-purple-500/20 bg-purple-500/[0.04] p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-purple-300">
                Illustrative pricing model
              </p>
              {CREATOR_REVENUE_EXAMPLES.map((example, i) => (
                <div key={i} className="mt-4 space-y-1">
                  <p className="text-sm font-semibold text-white">
                    {example.videosPerMonth} personalized videos per month
                  </p>
                  <p className="text-xs text-white/60">
                    ${example.pricePerVideo} per video × {example.videosPerMonth} videos =
                    {example.monthlyRevenue} monthly gross per client
                  </p>
                  <p className="text-xs text-white/60">
                    {example.annualRevenue} annual gross revenue per client
                  </p>
                </div>
              ))}
              <p className="mt-4 text-xs text-white/40 italic">
                {CREATOR_REVENUE_DISCLOSURE}
              </p>
            </div>
          </div>

        </div>

        <div className="mt-12 text-center">
          <p className="text-xl font-black tracking-tight text-white md:text-2xl">
            Find the business. Discover its assets. Personalize its content.
            Create its next marketing campaign.
          </p>
        </div>
      </div>
    </section>
  );
}
