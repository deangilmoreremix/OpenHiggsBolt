'use client';
import { useState } from 'react';
import { CyberWeekCta, startCheckout, useCyberWeek } from './CyberWeek';
import { CYBER_WEEK, TOTAL_VALUE, formatPrice } from '@/lib/cyberWeek';

/** Starts the lifetime checkout straight from the band. */
export function CyberWeekBuyNow({ className = '' }: { className?: string }) {
  const offer = useCyberWeek();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!offer.active) return null;
  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await startCheckout(true, 'lifetime');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Checkout failed. Please try again.');
      setBusy(false);
    }
  };
  return (
    <span className={className}>
      <button
        type="button"
        onClick={go}
        disabled={busy}
        data-testid="cyber-week-buy-now"
        className="fx-shine inline-flex items-center justify-center whitespace-nowrap rounded-full bg-gradient-to-r from-cyan-400 to-purple-500 px-6 py-3 text-sm font-black text-black shadow-lg shadow-cyan-500/20 transition hover:opacity-90 disabled:opacity-70"
      >
        {busy ? 'Redirecting…' : `Buy lifetime — ${formatPrice(CYBER_WEEK.lifetimePrice)}`}
      </button>
      {error && <span role="alert" className="mt-2 block text-sm text-red-300">{error}</span>}
    </span>
  );
}

/** A slim mid-page buy strip that jumps to #pricing. Renders nothing while the offer is off. */
export function CyberWeekBand({ id }: { id: string }) {
  const offer = useCyberWeek();
  if (!offer.active) return null;
  return (
    <div data-testid={`cyber-week-band-${id}`} className="border-y border-fuchsia-400/20 bg-gradient-to-r from-purple-600/15 via-fuchsia-500/15 to-cyan-400/15">
      <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-4 px-6 py-6 text-center md:flex-row md:text-left">
        <p className="text-lg font-black text-white">
          Cyber Week: everything for {formatPrice(CYBER_WEEK.lifetimePrice)} lifetime
          {offer.yearly ? ` or ${formatPrice(CYBER_WEEK.yearlyPrice)}/yr` : ''}{' '}
          <span className="block text-sm font-semibold text-white/55 md:inline">
            <s>{formatPrice(TOTAL_VALUE)}/yr value</s>
            {offer.seatsLeft !== null ? ` · ${offer.seatsLeft} spots left` : ''}
          </span>
        </p>
        <div className="flex flex-col items-center gap-2 sm:flex-row">
          <CyberWeekBuyNow />
          <CyberWeekCta label="Compare plans" className="!bg-none border border-white/20 !bg-transparent !text-white !shadow-none" />
        </div>
      </div>
    </div>
  );
}
