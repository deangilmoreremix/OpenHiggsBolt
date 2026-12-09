import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { getCyberWeekStatus } from '@/server/cyberWeekStatus';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const STRIPE_SECRET_KEY = (process.env.STRIPE_SECRET_KEY || '').trim();

let stripe: Stripe | null = null;
if (STRIPE_SECRET_KEY) stripe = new Stripe(STRIPE_SECRET_KEY, { apiVersion: '2026-08-26.dahlia' });

/** Whether the Cyber Week offer is on, how many spots are left and how many have been claimed. Archive the lifetime price in Stripe to end it early. */
export async function GET() {
  return NextResponse.json(await getCyberWeekStatus(stripe), {
    headers: { 'Cache-Control': 'public, s-maxage=20, stale-while-revalidate=40' },
  });
}
