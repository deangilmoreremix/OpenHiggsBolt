'use client';
import { CyberWeekCta, useCyberWeek } from './CyberWeek';
import { CYBER_WEEK, TOTAL_VALUE, formatPrice } from '@/lib/cyberWeek';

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
        <CyberWeekCta label="See plans & buy" />
      </div>
    </div>
  );
}
