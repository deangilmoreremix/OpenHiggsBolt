'use client';
import { timeLeft, type CyberWeekStatus } from '@/lib/cyberWeek';

/**
 * The warning that the offer is limited. Every line comes from real data: spots
 * left and buyers so far from Stripe, the end time from the owner's setting.
 * With no cap and no end time set it shows nothing, rather than guess.
 */
export function CyberWeekUrgency({ offer, className = '' }: { offer: CyberWeekStatus; className?: string }) {
  const left = offer.seatsLeft;
  const total = offer.seatsTotal;
  const ends = timeLeft(offer.endsAt);
  if (!offer.active || (left === null && !ends)) return null;

  const lines: string[] = [];
  if (left !== null && total !== null) {
    lines.push(left === 1 ? 'Only 1 spot left at this price.' : `Only ${left} of ${total} spots left at this price.`);
    if (offer.claimed > 0) {
      lines.push(`${offer.claimed} ${offer.claimed === 1 ? 'person has' : 'people have'} already claimed this offer.`);
    }
  }
  if (ends) lines.push(`Offer ends in ${ends}.`);

  return (
    <div
      role="note"
      data-testid="cyber-week-urgency"
      className={`rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-100 ${className}`}
    >
      <p className="font-black uppercase tracking-wider text-amber-300">⚠ Ending soon — limited availability</p>
      {lines.map((l) => (
        <p key={l} className="mt-1">{l}</p>
      ))}
      <p className="mt-1 text-amber-100/70">When it’s gone, Pro goes back to $299 and each upgrade to $397/yr.</p>
    </div>
  );
}
