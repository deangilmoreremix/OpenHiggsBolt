'use client';
import { useState } from 'react';
import { CyberWeekUrgency } from './CyberWeekUrgency';
import { startCheckout, useCyberWeek } from './CyberWeek';
import { CYBER_UPGRADES, CYBER_WEEK, FEATURE_COUNT, TOTAL_VALUE, formatPrice } from '@/lib/cyberWeek';

type Billing = 'lifetime' | 'yearly';

function PlanCard({
  billing,
  title,
  price,
  per,
  note,
  cta,
  highlight,
}: {
  billing: Billing;
  title: string;
  price: string;
  per: string;
  note: string;
  cta: string;
  highlight?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const buy = async () => {
    setBusy(true);
    setError(null);
    try {
      await startCheckout(true, billing);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  };
  return (
    <div
      data-testid={`cyber-week-plan-${billing}`}
      className={`landing-card relative flex flex-col rounded-3xl p-7 text-center ${
        highlight ? 'border-2 border-fuchsia-400/70 shadow-[0_0_60px_-15px_rgba(217,70,239,0.6)] lg:-my-3 lg:py-10' : ''
      }`}
    >
      {highlight && (
        <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gradient-to-r from-fuchsia-500 to-cyan-400 px-4 py-1 text-xs font-black uppercase tracking-wider text-black">
          Best value
        </span>
      )}
      <h3 className="text-xl font-bold text-white">{title}</h3>
      <p className="mt-4 text-5xl font-black text-white">
        {price}
        <span className="ml-1 text-lg font-semibold text-white/50">{per}</span>
      </p>
      <p className="mt-2 text-sm text-white/55">
        Total value <s className="text-white/60">{formatPrice(TOTAL_VALUE)}/yr</s>
      </p>
      <p className="mt-3 text-sm font-semibold text-fuchsia-200">{note}</p>
      <ul className="mt-5 space-y-2 text-left text-sm text-white/70">
        <li>✓ All {FEATURE_COUNT} features and studios</li>
        {CYBER_UPGRADES.map((u) => (
          <li key={u.id}>
            ✓ {u.name} <s className="text-white/40">{formatPrice(CYBER_WEEK.upgradeValue)}/yr</s>
          </li>
        ))}
        <li>✓ Every future update</li>
      </ul>
      <button
        type="button"
        onClick={buy}
        disabled={busy}
        className="fx-shine mt-6 w-full rounded-2xl bg-gradient-to-r from-cyan-400 to-purple-500 px-5 py-4 text-base font-black text-black shadow-lg shadow-cyan-500/20 transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-70"
      >
        {busy ? 'Redirecting to checkout…' : cta}
      </button>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      )}
      <p className="mt-3 text-xs text-white/40">30-day money-back guarantee.</p>
    </div>
  );
}

/** The two Cyber Week plans side by side. Renders nothing while the offer is off. */
export function CyberWeekPricing() {
  const offer = useCyberWeek();
  if (!offer.active) return null;
  return (
    <div data-testid="cyber-week-plans" className="mx-auto mt-12 max-w-4xl">
      <CyberWeekUrgency offer={offer} className="mx-auto mb-8 max-w-xl text-left" />
      <div className={`grid gap-6 ${offer.yearly ? 'md:grid-cols-2' : 'mx-auto max-w-md'}`}>
        <PlanCard
          billing="lifetime"
          title="Lifetime"
          price={formatPrice(CYBER_WEEK.lifetimePrice)}
          per="one-time"
          note="Pay once, yours for life"
          cta={`Get lifetime — ${formatPrice(CYBER_WEEK.lifetimePrice)}`}
          highlight
        />
        {offer.yearly && (
          <PlanCard
            billing="yearly"
            title="Yearly"
            price={formatPrice(CYBER_WEEK.yearlyPrice)}
            per="/year"
            note="Lowest upfront cost, cancel anytime"
            cta={`Start yearly — ${formatPrice(CYBER_WEEK.yearlyPrice)}/yr`}
          />
        )}
      </div>
      <p className="mt-6 text-center text-sm text-white/55">
        <a href="#cyber-week-features" className="underline underline-offset-2 hover:text-white">
          Compare all {FEATURE_COUNT} features
        </a>
      </p>
    </div>
  );
}
