'use client';

import { useState, useCallback } from 'react';
import { useEffect } from 'react';
import { gsap } from './fx/gsap';
import {
  CALCULATOR_DEFAULTS,
  CALCULATOR_DISCLOSURE,
} from './heroConstants';

/**
 * Interactive creator revenue calculator.
 * Browser-based JavaScript and local React state — no API calls, no external
 * infrastructure, no AI credits required.
 *
 * Inputs: number of clients, monthly videos per client, price per video,
 * optional monthly delivery cost per client.
 *
 * Outputs: monthly gross per client, total monthly gross, total annual gross,
 * monthly contribution after delivery costs, annual contribution after delivery costs.
 */
export default function CreatorRevenueCalculator() {
  const [clients, setClients] = useState(CALCULATOR_DEFAULTS.clients);
  const [videosPerClient, setVideosPerClient] = useState(CALCULATOR_DEFAULTS.videosPerClient);
  const [pricePerVideo, setPricePerVideo] = useState(CALCULATOR_DEFAULTS.pricePerVideo);
  const [monthlyDeliveryCostPerClient, setMonthlyDeliveryCostPerClient] =
    useState(CALCULATOR_DEFAULTS.monthlyDeliveryCostPerClient);

  useEffect(() => {
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.from('.calc-result', {
        y: 16,
        opacity: 0,
        duration: 0.6,
        stagger: 0.08,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: '.calculator-section',
          start: 'top 80%',
          once: true,
        },
      });
    });
    return () => mm.revert();
  }, []);

  // ── Calculations ───────────────────────────────────────────────────────
  const monthlyGrossPerClient = useCallback(
    () => videosPerClient * pricePerVideo,
    [videosPerClient, pricePerVideo],
  );

  const totalMonthlyGross = useCallback(
    () => clients * monthlyGrossPerClient(),
    [clients, monthlyGrossPerClient],
  );

  const totalAnnualGross = useCallback(
    () => totalMonthlyGross() * 12,
    [totalMonthlyGross],
  );

  const monthlyDeliveryCosts = useCallback(
    () => clients * monthlyDeliveryCostPerClient,
    [clients, monthlyDeliveryCostPerClient],
  );

  const monthlyContribution = useCallback(
    () => totalMonthlyGross() - monthlyDeliveryCosts(),
    [totalMonthlyGross, monthlyDeliveryCosts],
  );

  const annualContribution = useCallback(
    () => monthlyContribution() * 12,
    [monthlyContribution],
  );

  const currency = useCallback((value) => `$${value.toLocaleString()}`, []);

  const inputProps = {
    min: 0,
    step: 1,
    className:
      'w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-cyan-400/50 transition',
  };

  return (
    <section className="calculator-section border-y border-white/10 bg-[#030303] py-16 md:py-24">
      <div className="mx-auto max-w-7xl px-6">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">
            Revenue calculator
          </p>
          <h2 className="mt-4 text-3xl font-black tracking-tight md:text-4xl">
            How Much Could You Make Creating Personalized Content for Businesses?
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-white/60">
            Explore the potential revenue of offering personalized content as a
            monthly service to local businesses.
          </p>
        </div>

        {/* ── Controls ── */}
        <div className="calc-controls mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: 'Business clients',
              value: clients,
              onChange: (e) => setClients(Math.max(0, Number(e.target.value) || 0)),
              min: 1,
              step: 1,
            },
            {
              label: 'Monthly videos per client',
              value: videosPerClient,
              onChange: (e) => setVideosPerClient(Math.max(0, Number(e.target.value) || 0)),
              min: 1,
              step: 1,
            },
            {
              label: 'Price per video ($)',
              value: pricePerVideo,
              onChange: (e) => setPricePerVideo(Math.max(0, Number(e.target.value) || 0)),
              min: 0,
              step: 50,
            },
            {
              label: 'Monthly delivery cost per client ($)',
              value: monthlyDeliveryCostPerClient,
              onChange: (e) =>
                setMonthlyDeliveryCostPerClient(Math.max(0, Number(e.target.value) || 0)),
              min: 0,
              step: 10,
            },
          ].map((field) => (
            <div key={field.label} className="calc-control">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/50 mb-1">
                {field.label}
              </p>
              <div className="flex items-end gap-2">
                <input
                  type="number"
                  {...inputProps}
                  min={field.min}
                  step={field.step}
                  value={field.value}
                  onChange={field.onChange}
                />
                <input
                  type="range"
                  min={field.min}
                  max={
                    field.label === 'Price per video ($)' ? 2000 : field.label === 'Business clients' ? 50 : 20
                  }
                  step={field.step}
                  value={field.value}
                  onChange={(e) => field.onChange(e)}
                  className="w-full accent-cyan-400 h-1 bg-white/10 rounded-lg appearance-none cursor-pointer"
                />
              </div>
            </div>
          ))}
        </div>

        {/* ── Results ── */}
        <div className="calc-results mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: 'Monthly revenue per client',
              value: currency(monthlyGrossPerClient()),
              key: 'monthlyPerClient',
            },
            {
              label: 'Total monthly gross revenue',
              value: currency(totalMonthlyGross()),
              key: 'totalMonthly',
            },
            {
              label: 'Total annual gross revenue',
              value: currency(totalAnnualGross()),
              key: 'totalAnnual',
            },
            {
              label: 'Monthly contribution after delivery costs',
              value: currency(monthlyContribution()),
              key: 'monthlyContribution',
            },
            {
              label: 'Annual contribution after delivery costs',
              value: currency(annualContribution()),
              key: 'annualContribution',
            },
          ].map((result) => (
            <div
              key={result.key}
              className="calc-result rounded-3xl border border-white/10 bg-white/[0.02] p-6 md:p-8 text-center backdrop-blur-sm"
            >
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/50">
                {result.label}
              </p>
              <p className="mt-1 text-3xl font-black text-white md:text-4xl">
                {result.value}
              </p>
            </div>
          ))}
        </div>

        <p className="mt-8 text-xs text-white/40 text-center">
          {CALCULATOR_DISCLOSURE}
        </p>

        <p className="mt-2 text-xs text-white/50 text-center">
          Formula: monthly gross = clients × videos per client × price per video.
          Annual = monthly × 12. Contribution = gross − delivery costs.
        </p>
      </div>
    </section>
  );
}
