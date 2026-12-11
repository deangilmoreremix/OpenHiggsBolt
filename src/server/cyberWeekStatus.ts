import type Stripe from 'stripe';
import { INACTIVE_OFFER, offerFromLinks, offerFromPrices, type CyberWeekStatus } from '@/lib/cyberWeek';

const env = (k: string) => (process.env[k] || '').trim();

/** The Stripe price ids for the two Cyber Week plans. */
export function cyberPriceIds() {
  return { lifetime: env('STRIPE_PRICE_CYBER_LIFETIME'), yearly: env('STRIPE_PRICE_CYBER_YEARLY') };
}

/** The price, null when it has no id, or `undefined` when Stripe could not be reached. */
async function price(stripe: Stripe, id: string) {
  if (!id) return null;
  try {
    return await stripe.prices.retrieve(id);
  } catch (e) {
    console.error('cyber-week: price lookup failed', id, e instanceof Error ? e.message : e);
    return undefined;
  }
}

/** Paid checkout sessions that carry the Cyber Week offer: the real number of buyers. Only counted when a seat cap is set. */
async function countClaimed(stripe: Stripe): Promise<number> {
  const since = Math.floor(Date.now() / 1000) - 90 * 86400;
  let n = 0;
  for await (const s of stripe.checkout.sessions.list({ created: { gte: since }, limit: 100 })) {
    if (s.metadata?.offer === 'cyber-week' && s.payment_status === 'paid') n++;
  }
  return n;
}

/**
 * Live Cyber Week status. Env CYBER_WEEK_SEATS_TOTAL (spots) and
 * CYBER_WEEK_ENDS_AT (ISO time) are optional; the page only claims scarcity or
 * an end date when they are set. Any Stripe failure reads as "no offer".
 */
export async function getCyberWeekStatus(stripe: Stripe | null): Promise<CyberWeekStatus> {
  if (!stripe) {
    console.warn('cyber-week: no Stripe client (STRIPE_SECRET_KEY missing at runtime)');
    return offerFromLinks(env('CYBER_WEEK_ENDS_AT'));
  }
  const ids = cyberPriceIds();
  if (!ids.lifetime) console.warn('cyber-week: STRIPE_PRICE_CYBER_LIFETIME missing at runtime');
  try {
    const [lifetime, yearly] = await Promise.all([price(stripe, ids.lifetime), price(stripe, ids.yearly)]);
    if (lifetime === undefined) return offerFromLinks(env('CYBER_WEEK_ENDS_AT'));
    const seatsTotal = parseInt(env('CYBER_WEEK_SEATS_TOTAL'), 10);
    const claimed = lifetime?.active && seatsTotal > 0 ? await countClaimed(stripe) : 0;
    return offerFromPrices(lifetime, yearly, {
      seatsTotal: Number.isNaN(seatsTotal) ? null : seatsTotal,
      claimed,
      endsAt: env('CYBER_WEEK_ENDS_AT') || null,
    });
  } catch (e) {
    console.error('cyber-week: status failed', e instanceof Error ? e.message : e);
    return INACTIVE_OFFER;
  }
}
