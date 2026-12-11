import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { auth } from '@clerk/nextjs/server';
import { CYBER_WEEK, CYBER_BUNDLE_ENTITLEMENT } from '@/lib/cyberWeek';
import { getCyberWeekStatus } from '@/server/cyberWeekStatus';
import { ENTITLEMENTS } from '@/access/entitlements';

export const dynamic = "force-dynamic";

export const runtime = 'nodejs';

// Trimmed: a key or price pasted into the host's settings with a stray space or
// newline would otherwise make every checkout fail (the reseller routes trim too).
const STRIPE_SECRET_KEY = (process.env.STRIPE_SECRET_KEY || '').trim();
const STRIPE_PRICE_LIFETIME = (process.env.STRIPE_PRICE_LIFETIME || '').trim();
const STRIPE_PRICE_CYBER_LIFETIME = (process.env.STRIPE_PRICE_CYBER_LIFETIME || '').trim();
const STRIPE_PRICE_CYBER_YEARLY = (process.env.STRIPE_PRICE_CYBER_YEARLY || '').trim();
const STRIPE_PRODUCT_MAP = (process.env.NEXT_PUBLIC_STRIPE_PRODUCT_MAP ||
  process.env.STRIPE_PRODUCT_MAP ||
  '{}').trim();

/** The price -> entitlement map; a malformed map is logged and treated as empty, not a failed checkout. */
function productMap(): Record<string, string> {
  try {
    const map = JSON.parse(STRIPE_PRODUCT_MAP || '{}');
    return map && typeof map === 'object' ? (map as Record<string, string>) : {};
  } catch {
    console.error('[stripe checkout] STRIPE_PRODUCT_MAP is not valid JSON; using the default entitlement');
    return {};
  }
}

/**
 * Stripe's machine-readable error fields (type, code, param), safe to log and
 * return: they never contain the key or the request. The message is left out
 * because it can quote the key ("Invalid API key provided: sk_...").
 */
function stripeErrorInfo(err: unknown): { type?: string; code?: string; param?: string } | null {
  if (!err || typeof err !== 'object') return null;
  const { type, code, param } = err as { type?: unknown; code?: unknown; param?: unknown };
  if (typeof type !== 'string' || !type.startsWith('Stripe')) return null;
  return {
    type,
    ...(typeof code === 'string' ? { code } : {}),
    ...(typeof param === 'string' ? { param } : {}),
  };
}

let stripe: Stripe | null = null;
if (STRIPE_SECRET_KEY) {
  stripe = new Stripe(STRIPE_SECRET_KEY, {
    apiVersion: '2026-08-26.dahlia',
  });
}

function getOrigin(req: NextRequest): string {
  const fromEnv = process.env.NEXT_PUBLIC_APP_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, '');
  const url = req.headers.get('origin');
  if (url) return url.replace(/\/$/, '');
  return 'http://localhost:3000';
}

/**
 * Separately sold upgrades. Each product + billing has its own Stripe price (env key below); a yearly or monthly
 * price must be a recurring price in Stripe, GO-Viral a one-time price.
 */
const UPGRADE_PRICE_ENV: Record<string, { entitlement: string; prices: Record<string, string> }> = {
  'go-viral': { entitlement: ENTITLEMENTS.GO_VIRAL_AI, prices: { once: 'STRIPE_PRICE_GO_VIRAL' } },
  'smart-warmup': {
    entitlement: ENTITLEMENTS.SMART_WARMUP,
    prices: { yearly: 'STRIPE_PRICE_SMART_WARMUP_YEARLY', monthly: 'STRIPE_PRICE_SMART_WARMUP_MONTHLY' },
  },
  'video-outreach': {
    entitlement: ENTITLEMENTS.VIDEO_OUTREACH,
    prices: { yearly: 'STRIPE_PRICE_VIDEO_OUTREACH_YEARLY', monthly: 'STRIPE_PRICE_VIDEO_OUTREACH_MONTHLY' },
  },
  'smart-agent-sdr': {
    entitlement: ENTITLEMENTS.SMART_AGENT_SDR,
    prices: { yearly: 'STRIPE_PRICE_SMART_AGENT_SDR_YEARLY', monthly: 'STRIPE_PRICE_SMART_AGENT_SDR_MONTHLY' },
  },
};

export async function POST(req: NextRequest) {
  if (!stripe) {
    console.error('[stripe checkout] STRIPE_SECRET_KEY is not configured');
    return NextResponse.json(
      { error: 'Payments are not configured. Please contact support.' },
      { status: 500 }
    );
  }

  let clerkUserId: string | null = null;
  try {
    const authResult = await auth();
    clerkUserId = authResult?.userId || null;
  } catch {
    clerkUserId = null;
  }

  let body: { offer?: string; billing?: string; product?: string } = {};
  try {
    body = (await req.json()) ?? {};
  } catch {
    body = {};
  }

  if (body.product !== undefined) {
    const upgrade = Object.prototype.hasOwnProperty.call(UPGRADE_PRICE_ENV, body.product) ? UPGRADE_PRICE_ENV[body.product] : undefined;
    const envKey = upgrade && typeof body.billing === 'string' && Object.prototype.hasOwnProperty.call(upgrade.prices, body.billing)
      ? upgrade.prices[body.billing]
      : '';
    if (!upgrade || !envKey) {
      return NextResponse.json({ error: 'Unknown product or billing option.', code: 'unknown_product' }, { status: 400 });
    }
    const upgradePrice = (process.env[envKey] || '').trim();
    if (!upgradePrice) {
      console.error(`[stripe checkout] ${envKey} is not configured`);
      return NextResponse.json({ error: 'This plan is temporarily unavailable. Please try again later.' }, { status: 500 });
    }
    const upgradeOrigin = getOrigin(req);
    try {
      const session = await stripe.checkout.sessions.create({
        mode: body.billing === 'once' ? 'payment' : 'subscription',
        payment_method_types: ['card'],
        line_items: [{ price: upgradePrice, quantity: 1 }],
        success_url: `${upgradeOrigin}/?purchase=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${upgradeOrigin}/#pricing`,
        allow_promotion_codes: true,
        metadata: {
          ...(clerkUserId ? { clerk_user_id: clerkUserId } : {}),
          entitlement: upgrade.entitlement,
          plan: `${body.product}_${body.billing}`,
        },
        ...(body.billing === 'once' ? {} : { subscription_data: { metadata: { entitlement: upgrade.entitlement, ...(clerkUserId ? { clerk_user_id: clerkUserId } : {}) } } }),
      });
      if (!session.url) return NextResponse.json({ error: 'Failed to create checkout session.' }, { status: 500 });
      return NextResponse.json({ url: session.url, sessionId: session.id });
    } catch (err: any) {
      const info = stripeErrorInfo(err);
      console.error('[stripe checkout] failed to create upgrade session:', info ?? (err?.message || 'unknown error'));
      return NextResponse.json({ error: 'Failed to start checkout. Please try again.', ...(info?.code ? { code: info.code } : {}) }, { status: 500 });
    }
  }

  if (!STRIPE_PRICE_LIFETIME) {
    console.error('[stripe checkout] STRIPE_PRICE_LIFETIME is not configured');
    return NextResponse.json(
      { error: 'The Pro plan is temporarily unavailable. Please try again later.' },
      { status: 500 }
    );
  }

  const wantsOffer = body.offer === CYBER_WEEK.offerId;
  const yearly = wantsOffer && body.billing === 'yearly';

  // The page showed a Cyber Week price: charge it, or say it is gone. Never
  // quietly charge the regular price after showing the sale price.
  let priceId = STRIPE_PRICE_LIFETIME;
  if (wantsOffer) {
    priceId = yearly ? STRIPE_PRICE_CYBER_YEARLY : STRIPE_PRICE_CYBER_LIFETIME;
    // Same limits the page showed: price live, spots left, not past the end time.
    const status = await getCyberWeekStatus(stripe);
    const live = Boolean(priceId) && status.active && (!yearly || status.yearly);
    if (!live) {
      return NextResponse.json(
        { error: 'The Cyber Week offer has ended or sold out. The regular price still applies.', code: 'offer_unavailable' },
        { status: 409 }
      );
    }
  }

  const origin = getOrigin(req);
  const successUrl = `${origin}/?purchase=success&session_id={CHECKOUT_SESSION_ID}#pricing`;
  const cancelUrl = `${origin}/#pricing`;

  try {
    const entitlement = productMap()[priceId] || (wantsOffer ? CYBER_BUNDLE_ENTITLEMENT : 'smartvideo_go');

    const session = await stripe.checkout.sessions.create({
      mode: yearly ? 'subscription' : 'payment',
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: successUrl,
      cancel_url: cancelUrl,
      allow_promotion_codes: true,
      metadata: {
        ...(wantsOffer ? { offer: CYBER_WEEK.offerId } : {}),
        ...(clerkUserId ? { clerk_user_id: clerkUserId } : {}),
        entitlement,
        plan: yearly ? 'pro_yearly' : 'pro_lifetime',
      },
    });

    if (!session.url) {
      return NextResponse.json(
        { error: 'Failed to create checkout session.' },
        { status: 500 }
      );
    }

    return NextResponse.json({ url: session.url, sessionId: session.id });
  } catch (err: any) {
    const info = stripeErrorInfo(err);
    // Stripe errors: type/code/param only (their message can quote the key).
    // Anything else (a bug here, a non-Stripe failure) keeps its message.
    console.error('[stripe checkout] failed to create session:', info ?? (err?.message || err?.name || 'unknown error'));
    return NextResponse.json(
      {
        error: 'Failed to start checkout. Please try again.',
        // Stripe's error code (e.g. resource_missing, api_key_expired), so a
        // misconfigured key or price can be diagnosed from the response.
        ...(info?.code ? { code: info.code } : info ? { code: info.type } : {}),
        ...(info?.param ? { param: info.param } : {}),
      },
      { status: 500 }
    );
  }
}
