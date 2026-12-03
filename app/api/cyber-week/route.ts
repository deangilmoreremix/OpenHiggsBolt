import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { INACTIVE_OFFER, offerFromPrices } from '@/lib/cyberWeek';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const STRIPE_SECRET_KEY = (process.env.STRIPE_SECRET_KEY || '').trim();
const LIFETIME = (process.env.STRIPE_PRICE_CYBER_LIFETIME || '').trim();
const YEARLY = (process.env.STRIPE_PRICE_CYBER_YEARLY || '').trim();

let stripe: Stripe | null = null;
if (STRIPE_SECRET_KEY) stripe = new Stripe(STRIPE_SECRET_KEY, { apiVersion: '2026-08-26.dahlia' });

async function activePrice(id: string) {
  if (!stripe || !id) return null;
  try {
    return await stripe.prices.retrieve(id);
  } catch {
    return null;
  }
}

/** Whether the Cyber Week offer is on. Any failure reads as "no offer": archive the price in Stripe to end it. */
export async function GET() {
  const [lifetime, yearly] = await Promise.all([activePrice(LIFETIME), activePrice(YEARLY)]);
  return NextResponse.json(offerFromPrices(lifetime, yearly), {
    headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' },
  });
}
