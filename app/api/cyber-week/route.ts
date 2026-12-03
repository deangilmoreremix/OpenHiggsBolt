import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { INACTIVE_OFFER, offerFromCoupon } from '@/lib/cyberWeek';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const STRIPE_SECRET_KEY = (process.env.STRIPE_SECRET_KEY || '').trim();
const COUPON_ID = (process.env.STRIPE_CYBER_WEEK_COUPON || '').trim();

let stripe: Stripe | null = null;
if (STRIPE_SECRET_KEY) stripe = new Stripe(STRIPE_SECRET_KEY, { apiVersion: '2026-08-26.dahlia' });

/** Live Cyber Week offer status: whether it is on and how many seats are left. Any failure reads as "no offer". */
export async function GET() {
  if (!stripe || !COUPON_ID) return NextResponse.json(INACTIVE_OFFER);
  try {
    const coupon = await stripe.coupons.retrieve(COUPON_ID);
    return NextResponse.json(offerFromCoupon(coupon), {
      headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' },
    });
  } catch {
    return NextResponse.json(INACTIVE_OFFER);
  }
}
