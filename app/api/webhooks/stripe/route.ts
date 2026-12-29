import { upgradePriceEntitlements } from '@/lib/upgradePriceEnv';
import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { getSupabaseAdmin } from '@/src/lib/supabaseServer';
import {
  accountIdOfRowKey,
  isClaimedRowKey,
  isEmailOnlyClerkId,
  emailOnlyClerkId,
  grantEntitlement,
  purchaseRowKey,
  revokeEntitlement,
  setEntitlementStatus,
} from '@/access/resolveAccess';
import { ENTITLEMENTS, type EntitlementStatus } from '@/access/entitlements';
import { applyResellerPurchase } from '@/lib/reseller/entitlements';
import { getResellerPackage, getResellerPackageIdForPriceId } from '@/lib/reseller/packages';
import { grantGuestPurchase } from '@/lib/guestPurchase';
import { entitlementsForProduct } from '@/lib/stripeProductEntitlements';

export const dynamic = "force-dynamic";

export const runtime = 'nodejs';

const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || '';

let stripe: Stripe | null = null;
if (STRIPE_SECRET_KEY) {
  stripe = new Stripe(STRIPE_SECRET_KEY, {
    apiVersion: '2026-08-26.dahlia',
  });
}

const IDEMPOTENCY_TABLE = 'stripe_webhook_events';

// Entitlement keys that may be granted from checkout session metadata.
const METADATA_ENTITLEMENT_KEYS = new Set<string>(Object.values(ENTITLEMENTS));

// Events whose side effects are applied to Supabase. Everything else (including
// payment_intent.succeeded) is acknowledged without mutation.
const HANDLED_EVENTS = new Set<string>([
  'checkout.session.completed',
  'charge.refunded',
  'charge.dispute.created',
  'refund.created',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
]);

class WebhookStatusError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function normalizeEmail(email: string): string {
  return email.toLowerCase().trim();
}

function idOf(value: any): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && typeof value.id === 'string') return value.id;
  return '';
}

export function getStripeProductMap(): Record<string, string> {
  const envMap = (process.env.NEXT_PUBLIC_STRIPE_PRODUCT_MAP ||
    process.env.STRIPE_PRODUCT_MAP ||
    '{}').trim();

  try {
    const parsed = JSON.parse(envMap) as Record<string, string>;
    // The upgrade prices come from their STRIPE_PRICE_* env vars; an explicit map entry for the same price wins.
    return { ...upgradePriceEntitlements(), ...parsed };
  } catch {
    console.error('[stripe webhook] invalid STRIPE_PRODUCT_MAP JSON');
    return { ...upgradePriceEntitlements() };
  }
}

/**
 * A STRIPE_PRODUCT_MAP value normally names one entitlement ("go_viral_ai"). A bundle price can name several,
 * joined with "+" ("go_viral_ai+video_outreach"); a purchase then grants every one of them. Commas and spaces
 * also separate, duplicates collapse, and the order is kept.
 */
export function splitEntitlements(value: string): string[] {
  const seen = new Set<string>();
  for (const part of String(value || '').split(/[+,\s]+/)) {
    const key = part.trim();
    if (key) seen.add(key);
  }
  return [...seen];
}

export function resolveEntitlementFromSession(session: Stripe.Checkout.Session): string {
  const lineItems = session.line_items?.data || [];
  const priceId = lineItems[0]?.price?.id || '';

  if (!priceId) {
    return '';
  }

  const map = getStripeProductMap();
  const mapped = map[priceId];
  if (mapped) return mapped;

  return '';
}

export function resolveEntitlementFromMetadata(session: Stripe.Checkout.Session): string {
  const metadata = (session?.metadata || {}) as Record<string, unknown>;
  const value = typeof metadata.entitlement === 'string' ? metadata.entitlement.trim() : '';

  if (!value) return '';
  return METADATA_ENTITLEMENT_KEYS.has(value) ? value : '';
}

async function resolveEntitlementFromSessionId(sessionId: string): Promise<string> {
  if (!stripe) {
    return '';
  }

  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId, {
      expand: ['line_items'],
    });

    return resolveEntitlementFromSession(session);
  } catch (err) {
    console.error('[stripe webhook] failed to retrieve session line items:', err);
    return '';
  }
}

// ---------------------------------------------------------------------------
// Activation is webhook-only.
//
// The checkout success URL (`/?purchase=success&session_id=...`) grants NOTHING.
// It is a landing page anybody can visit or guess, so paid functionality must
// never be unlocked merely because someone landed on it. Every entitlement
// change in this repo is driven exclusively by the signature-verified Stripe
// events handled below, which means a purchase only becomes durable once
// Stripe has actually confirmed it (and refunds/disputes revoke it).
// ---------------------------------------------------------------------------

async function recordPurchase(params: {
  sessionId: string;
  clerkUserId: string | null;
  email: string;
  customerId: string;
  paymentIntentId: string;
  priceId: string;
  entitlementKey: string;
  amountTotal: number | null;
  currency: string | null;
  livemode: boolean;
  metadata: Record<string, any>;
}): Promise<void> {
  const supabase = getSupabaseAdmin();

  const { error } = await supabase
    .from('user_purchases')
    .upsert(
      {
        clerk_user_id: params.clerkUserId,
        email: params.email,
        stripe_session_id: params.sessionId,
        stripe_customer_id: params.customerId || null,
        stripe_payment_intent_id: params.paymentIntentId || null,
        stripe_price_id: params.priceId || null,
        entitlement_key: params.entitlementKey || null,
        amount_total: params.amountTotal,
        currency: params.currency,
        purchase_status: 'paid',
        livemode: params.livemode,
        metadata: params.metadata || {},
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'stripe_session_id' }
    );

  if (error) {
    console.error('[stripe webhook] failed to record purchase:', error);
    throw new Error('Failed to record purchase');
  }
}

/** The row key a checkout session was recorded under, when it was processed before. */
async function ledgerRowKey(sessionId: string): Promise<string> {
  const { data, error } = await getSupabaseAdmin()
    .from('user_purchases')
    .select('clerk_user_id')
    .eq('stripe_session_id', sessionId)
    .maybeSingle();
  if (error) throw new Error('Failed to look up purchase');
  return String(data?.clerk_user_id || '');
}

type LedgerPurchase = {
  clerk_user_id?: string | null;
  email?: string | null;
  stripe_customer_id?: string | null;
  stripe_payment_intent_id?: string | null;
  metadata?: Record<string, unknown> | null;
};

/**
 * The keys of the entitlement rows that hold these purchases. The ledger names the row, so nothing else is touched: the address on a
 * purchase may be somebody else's, typed at checkout. Only purchases recorded before the ledger named the row (no key), or whose
 * placeholder is no longer there, are looked for by Stripe customer and then by address.
 */
async function rowKeysForPurchases(purchases: LedgerPurchase[]): Promise<string[]> {
  const supabase = getSupabaseAdmin();
  const lookup = async (column: string, value: string): Promise<string[]> => {
    const { data, error } = await supabase.from('user_entitlements').select('clerk_user_id').eq(column, value);
    if (error) throw new Error('Failed to look up entitlement');
    return (data || []).map((row: { clerk_user_id: string }) => String(row.clerk_user_id));
  };

  const keys = new Set<string>();
  for (const purchase of purchases) {
    const key = purchase.clerk_user_id || '';
    let found = key ? await lookup('clerk_user_id', key) : [];
    // A claim moves the ledger before the row. A claimed key ends in the row's own id, which finds it wherever it is.
    if (found.length === 0 && isClaimedRowKey(key)) found = await lookup('id', key.slice(key.indexOf('#') + 1));
    if (!key || (isEmailOnlyClerkId(key) && found.length === 0)) {
      if (purchase.stripe_customer_id) found = await lookup('stripe_customer_id', purchase.stripe_customer_id);
      if (found.length === 0 && purchase.email) {
        found = await lookup('email', normalizeEmail(purchase.email));
        // A row that holds a recorded purchase holds that one, not this one, which has no key.
        if (found.length > 0) {
          const { data, error } = await supabase.from('user_purchases').select('clerk_user_id').in('clerk_user_id', found);
          if (error) throw new Error('Failed to look up purchase');
          const recorded = new Set((data || []).map((row: { clerk_user_id: string }) => row.clerk_user_id));
          found = found.filter((rowKey) => !recorded.has(rowKey));
        }
      }
    }
    for (const rowKey of found) keys.add(rowKey);
  }
  return [...keys];
}

type EventClaim = 'claimed' | 'duplicate' | 'unavailable';

async function claimWebhookEvent(event: Stripe.Event): Promise<EventClaim> {
  try {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from(IDEMPOTENCY_TABLE)
      .insert({ id: event.id, type: event.type });

    if (!error) {
      return 'claimed';
    }

    if (error.code === '23505') {
      return 'duplicate';
    }

    console.warn('[stripe webhook] idempotency ledger unavailable, processing anyway:', error.message);
    return 'unavailable';
  } catch (err: any) {
    console.warn(
      '[stripe webhook] idempotency ledger unavailable, processing anyway:',
      err?.message || err
    );
    return 'unavailable';
  }
}

async function releaseWebhookEvent(event: Stripe.Event): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    await supabase.from(IDEMPOTENCY_TABLE).delete().eq('id', event.id);
  } catch (err: any) {
    console.warn('[stripe webhook] failed to release event claim:', err?.message || err);
  }
}

async function handleCheckoutSessionCompleted(event: Stripe.Event): Promise<void> {
  const session = event.data.object as Stripe.Checkout.Session;
  const customerEmail = session.customer_details?.email || session.customer_email || '';
  const customerId = idOf(session.customer);
  const metadata = (session.metadata || {}) as Record<string, string>;
  const clerkUserId = metadata.clerk_user_id || '';
  const subscriptionId =
    metadata.stripe_subscription_id || idOf(session.subscription) || '';
  const paymentIntentId = idOf(session.payment_intent);

  if (!customerEmail) {
    throw new WebhookStatusError(400, 'No customer email');
  }

  const normalizedEmail = normalizeEmail(customerEmail);

  // The entitlement row this purchase goes to. A row of the buyer's account when they were signed in (the id is set by our server when
  // the checkout is created; handleSubscriptionEvent uses the same key, as either event can come first), else the email placeholder: the address was only typed, so it never selects an account by itself. An event
  // that is processed again uses the row the purchase is already on, which may have been claimed since.
  const rowKey =
    (await ledgerRowKey(session.id)) ||
    (clerkUserId
      ? purchaseRowKey(clerkUserId, subscriptionId || session.id)
      : purchaseRowKey(emailOnlyClerkId(normalizedEmail), session.id));

  const record = (entitlementKeys: string[]) =>
    recordPurchase({
      sessionId: session.id,
      clerkUserId: rowKey,
      email: normalizedEmail,
      customerId,
      paymentIntentId,
      priceId: session.line_items?.data?.[0]?.price?.id || '',
      entitlementKey: entitlementKeys.join('+'),
      amountTotal: session.amount_total ?? null,
      currency: session.currency ?? null,
      livemode: Boolean(session.livemode),
      metadata: {
        checkout_mode: session.mode || null,
        payment_status: session.payment_status || null,
        stripe_subscription_id: subscriptionId || null,
        entitlements: entitlementKeys,
      },
    });

  // ── Reseller commerce (ADDITIVE) ──────────────────────────────────────────
  // Reseller packages (apps_studio_diy / apps_studio_training) are sold with
  // their own Stripe price IDs, configured via RESELLER_STRIPE_PRICE_* env
  // vars. When a completed checkout matches a reseller price, grant the
  // reseller entitlement(s) via applyResellerPurchase and record the purchase
  // in user_purchases (first, so it is never dropped) and reseller_purchases,
  // then stop. Non-reseller prices fall through to the
  // existing entitlement handling below, unchanged.
  let sessionPriceId = session.line_items?.data?.[0]?.price?.id || '';
  let resellerPackageId = getResellerPackageIdForPriceId(sessionPriceId);
  if (!sessionPriceId && stripe) {
    // The webhook payload can omit line items; retrieve the session so a
    // reseller price is still resolved (same fallback the entitlement path
    // below uses).
    try {
      const retrieved = await stripe.checkout.sessions.retrieve(session.id, {
        expand: ['line_items'],
      });
      sessionPriceId =
        (retrieved as Stripe.Checkout.Session).line_items?.data?.[0]?.price?.id || '';
      resellerPackageId = getResellerPackageIdForPriceId(sessionPriceId);
    } catch (err: any) {
      // Without the line items a paid purchase would be taken for an unknown product. Stripe sends the event again.
      console.error('[stripe webhook] failed to retrieve session for reseller check:', err?.message || err);
      throw err;
    }
  }
  if (resellerPackageId) {
    try {
      await record([...(getResellerPackage(resellerPackageId)?.grantsEntitlements || [])]);
      await applyResellerPurchase({
        rowKey,
        email: normalizedEmail,
        packageId: resellerPackageId,
        stripeSessionId: session.id,
        stripeCustomerId: customerId,
        amountTotal: session.amount_total ?? null,
        currency: session.currency ?? null,
      });
    } catch (err: any) {
      console.error('[stripe webhook] reseller purchase failed:', err?.message || err);
      throw err;
    }
    return;
  }
  // ── End reseller commerce (ADDITIVE) ──────────────────────────────────────

  // Every access key this checkout grants: price map (env), product map
  // (src/lib/stripeProductEntitlements), and checkout metadata, across ALL
  // line items - a checkout with a base product plus an upgrade grants both.
  const entitlementKeys = await resolveEntitlementKeysForSession(session);

  if (entitlementKeys.length === 0) {
    console.warn('[stripe webhook] no SmartVideo product in session:', session.id);
    return;
  }

  // (a) Record the verified purchase first: it must never be dropped.
  await record(entitlementKeys);

  const grantOpts: any = {
    stripe_customer_id: customerId || undefined,
    stripe_subscription_id: subscriptionId || undefined,
  };

  // (b) A signed-in buyer: a row of their account, whatever address they typed. Nothing that belongs to that address is touched.
  if (!isEmailOnlyClerkId(rowKey)) {
    for (const key of entitlementKeys) {
      await grantEntitlement(rowKey, normalizedEmail, key, 'stripe', grantOpts);
    }
    return;
  }

  // (c) A guest: to the account that verified the address, or waiting on the placeholder row with an invitation.
  await grantGuestPurchase(rowKey, normalizedEmail, entitlementKeys, grantOpts);
}

/**
 * All access keys a checkout grants. Reads the line items (retrieving the
 * session when the event omits them) and maps each by price (env
 * STRIPE_PRODUCT_MAP) or product (stripeProductEntitlements), plus a
 * metadata.entitlement override.
 */
export async function resolveEntitlementKeysForSession(
  session: Stripe.Checkout.Session
): Promise<string[]> {
  let lineItems = session.line_items?.data || [];
  if (lineItems.length === 0 && stripe) {
    try {
      const retrieved = await stripe.checkout.sessions.retrieve(session.id, {
        expand: ['line_items'],
      });
      lineItems = (retrieved as Stripe.Checkout.Session).line_items?.data || [];
    } catch (err: any) {
      // Never "no product": the purchase would be acknowledged and lost. Stripe sends the event again.
      console.error('[stripe webhook] failed to retrieve session line items:', err?.message || err);
      throw err;
    }
  }

  const priceMap = getStripeProductMap();
  const keys = new Set<string>();
  for (const item of lineItems) {
    const priceId = item.price?.id || '';
    const productId = idOf(item.price?.product);
    // An explicit price mapping is authoritative; the product map only fills in
    // for prices that are not mapped (so a bundle price never gains extra keys).
    const mapped = priceId && priceMap[priceId] ? splitEntitlements(String(priceMap[priceId])) : [];
    for (const k of mapped.length ? mapped : entitlementsForProduct(productId)) keys.add(k);
  }
  // Checkout metadata is only a fallback when no line item maps to an entitlement.
  if (keys.size === 0) {
    const fromMetadata = resolveEntitlementFromMetadata(session);
    if (fromMetadata) keys.add(fromMetadata);
  }
  return Array.from(keys);
}

/** A Dispute may carry nothing but the charge id: the charge then says which purchase it is about. */
async function revokeForDispute(event: Stripe.Event): Promise<void> {
  const dispute = event.data.object as Stripe.Dispute;
  const reason = `${event.type}:${event.id}`;
  if (await handleRefundLike(dispute, 'disputed', reason)) return;

  const chargeRef = dispute.charge;
  if (typeof chargeRef !== 'string' || !chargeRef) {
    console.warn(`[stripe webhook] dispute ${dispute.id} has no charge reference`);
    return;
  }
  if (!stripe) {
    console.warn('[stripe webhook] stripe client unavailable for dispute charge lookup');
    return;
  }

  let charge: Stripe.Charge;
  try {
    charge = await stripe.charges.retrieve(chargeRef);
  } catch (err: any) {
    console.warn(
      `[stripe webhook] failed to retrieve charge for dispute ${dispute.id}:`,
      err?.message || err
    );
    return;
  }
  await handleRefundLike(charge, 'disputed', reason);
}

/** The subscription whose invoice this payment paid. Empty when Stripe names none; throws when Stripe cannot be asked. */
async function subscriptionOfPayment(paymentIntentId: string): Promise<string> {
  if (!paymentIntentId || !stripe) return '';
  const { data } = await stripe.invoicePayments.list({
    payment: { type: 'payment_intent', payment_intent: paymentIntentId },
    expand: ['data.invoice'],
    limit: 1,
  });
  const invoice = data[0]?.invoice as Stripe.Invoice | undefined;
  return idOf(invoice?.parent?.subscription_details?.subscription);
}

/**
 * Refund / dispute handling: mark the ledger purchase and revoke the entitlement
 * row it is on. The purchase is found by payment intent. A subscription's payments
 * have intents the ledger never saw: those are found by the subscription Stripe
 * names. When it names none, no subscription is ended. Only when the ledger has
 * nothing of this customer is the row looked for by the event's own customer and
 * email.
 * Repeated events are no-ops. Returns whether a row was found.
 */
async function handleRefundLike(
  object: any,
  purchaseStatus: 'refunded' | 'disputed',
  reason: string
): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  const paymentIntentId = idOf(object.payment_intent);
  const customerId = idOf(object.customer);

  const ledger = async (column: string, value: string): Promise<LedgerPurchase[]> => {
    if (!value) return [];
    const { data, error } = await supabase.from('user_purchases').select('*').eq(column, value);
    if (error) {
      console.error('[stripe webhook] purchase lookup failed:', error);
      throw new Error('Failed to look up purchase');
    }
    return data || [];
  };

  let subscriptionId = '';
  let customerPurchases: LedgerPurchase[] = [];
  let purchases = await ledger('stripe_payment_intent_id', paymentIntentId);
  const listed = purchases.length > 0;
  if (listed) {
    const { error: updateError } = await supabase
      .from('user_purchases')
      .update({ purchase_status: purchaseStatus, updated_at: new Date().toISOString() })
      .eq('stripe_payment_intent_id', paymentIntentId);

    if (updateError) {
      console.error(`[stripe webhook] failed to mark purchase ${purchaseStatus}:`, updateError);
      throw new Error('Failed to update purchase status');
    }
  } else {
    customerPurchases = await ledger('stripe_customer_id', customerId);
    try {
      subscriptionId = await subscriptionOfPayment(paymentIntentId);
    } catch (err) {
      // Never guess what was refunded: Stripe sends the event again.
      console.error('[stripe webhook] failed to find the subscription of a payment:', err instanceof Error ? err.message : err);
      throw err;
    }
    if (subscriptionId) {
      const purchase = await ledgerPurchaseOfSubscription(customerId, subscriptionId);
      purchases = purchase ? [purchase] : [];
    } else if (!paymentIntentId) {
      // Nothing says which payment this is: only a one-time purchase that was recorded without its payment can be meant.
      purchases = customerPurchases.filter(
        (purchase) => !purchase.stripe_payment_intent_id && purchase.metadata?.checkout_mode === 'payment'
      );
    }
  }
  if (purchases.length === 0 && customerPurchases.length === 0) {
    purchases = [
      {
        clerk_user_id: object.metadata?.clerk_user_id,
        email: object.receipt_email || object.billing_details?.email,
        stripe_customer_id: customerId,
      },
    ];
  }

  let rowKeys = (await readRows('stripe_subscription_id', subscriptionId)).map((row) => row.clerk_user_id);
  if (rowKeys.length === 0) {
    rowKeys = await rowKeysForPurchases(purchases);
    if (!listed) {
      const found = rowKeys.length;
      rowKeys = await withoutOtherSubscriptions(rowKeys);
      if (!subscriptionId && rowKeys.length === 0 && (found > 0 || customerPurchases.length > 0)) {
        console.warn(
          `[stripe webhook] ${reason}: Stripe names no subscription for this payment, so none was ended. Check by hand: payment ${paymentIntentId || '(none)'}, customer ${customerId || '(none)'}`
        );
      }
    }
  }
  if (rowKeys.length === 0) {
    // A claim can move the purchase between reading the ledger and looking for its row. Then this was not a real miss.
    if (listed) {
      const keys = (rows: LedgerPurchase[]) => rows.map((row) => row.clerk_user_id || '').sort().join();
      if (keys(await ledger('stripe_payment_intent_id', paymentIntentId)) !== keys(purchases)) {
        throw new Error('Purchase moved while it was being looked up');
      }
    }
    console.warn(`[stripe webhook] no entitlement row matched ${reason}:`, object.id);
    return false;
  }

  for (const clerkUserId of rowKeys) {
    // revokeEntitlement is the canonical revocation: status flip to 'inactive'
    // (never a delete), so hasSmartVideoGo() resolves false everywhere.
    const { matched } = await revokeEntitlement({ clerkUserId }, { reason });
    // The row moved after it was looked up (a claim finishing). Fail, so Stripe sends the event again.
    if (matched === 0) throw new Error('Entitlement row moved while it was being revoked');
    // Also record the revocation reason so the audit trail is searchable.
    const { error: reasonError } = await supabase
      .from('user_entitlements')
      .update({ revoked_reason: reason, updated_at: new Date().toISOString() })
      .eq('clerk_user_id', clerkUserId);
    if (reasonError) {
      console.warn('[stripe webhook] failed to record revoked_reason:', reasonError.message);
    }
  }
  return true;
}

function mapSubscriptionStatus(status?: string | null): EntitlementStatus {
  switch (status) {
    case 'active':
    case 'trialing':
      return 'active';
    case 'canceled':
    case 'unpaid':
    case 'incomplete_expired':
    case 'past_due':
      return 'expired';
    default:
      return 'pending';
  }
}

type SubscriptionRow = {
  clerk_user_id: string;
  email?: string | null;
  status?: string | null;
  entitlements?: Record<string, boolean> | null;
  stripe_subscription_id?: string | null;
};

async function readRows(column: string, value: string): Promise<SubscriptionRow[]> {
  if (!value) return [];
  const { data, error } = await getSupabaseAdmin().from('user_entitlements').select('*').eq(column, value);
  if (error) throw new Error('Failed to look up entitlement');
  return data || [];
}

/** Of these keys, those whose row records no subscription. For a payment or subscription that no row records. */
async function withoutOtherSubscriptions(rowKeys: string[]): Promise<string[]> {
  const rows = (await Promise.all(rowKeys.map((key) => readRows('clerk_user_id', key)))).flat();
  return rows.filter((row) => !row.stripe_subscription_id).map((row) => row.clerk_user_id);
}

/** A one-time purchase made while signed in: its row is keyed by the checkout session and records no subscription. */
const isOneTimeKey = (rowKey: string, subscriptionId: unknown) => rowKey.includes('#cs_') && !subscriptionId;

/**
 * The customer's rows from before the subscription id was recorded, which may hold this subscription. Not a row that records another
 * subscription, a one-time purchase, a lifetime grant, or only other products.
 */
function rowsWithoutSubscriptionId(customerRows: SubscriptionRow[], entitlementKeys: string[]): SubscriptionRow[] {
  return customerRows.filter(
    (row) =>
      !row.stripe_subscription_id &&
      row.status !== 'lifetime' &&
      !isOneTimeKey(row.clerk_user_id, row.stripe_subscription_id) &&
      (entitlementKeys.length === 0 || entitlementKeys.some((key) => row.entitlements?.[key] === true))
  );
}

/** The ledger's purchase of this subscription; else the customer's latest one from before the ledger recorded subscriptions. */
async function ledgerPurchaseOfSubscription(customerId: string, subscriptionId: string): Promise<LedgerPurchase | null> {
  if (!customerId) return null;
  const { data, error } = await getSupabaseAdmin()
    .from('user_purchases')
    .select('*')
    .eq('stripe_customer_id', customerId)
    .order('created_at', { ascending: false });
  if (error) throw new Error('Failed to look up purchase');
  const purchases = (data || []) as LedgerPurchase[];
  return (
    purchases.find((purchase) => subscriptionId && purchase.metadata?.stripe_subscription_id === subscriptionId) ||
    purchases.find(
      (purchase) =>
        !purchase.metadata?.stripe_subscription_id &&
        !purchase.stripe_payment_intent_id &&
        purchase.metadata?.checkout_mode !== 'payment' &&
        !isOneTimeKey(purchase.clerk_user_id || '', null)
    ) ||
    null
  );
}

/** The row an active subscription is granted on: the one it is already on, else one of its own. */
async function rowForSubscription(
  subscriptionId: string,
  customerId: string,
  clerkUserId: string,
  entitlementKeys: string[]
): Promise<{ key: string; email: string } | null> {
  const customerRows = await readRows('stripe_customer_id', customerId);
  const [known] = [
    ...(await readRows('stripe_subscription_id', subscriptionId)),
    ...rowsWithoutSubscriptionId(customerRows, entitlementKeys),
  ];
  if (known) return { key: known.clerk_user_id, email: known.email || '' };

  const purchase = await ledgerPurchaseOfSubscription(customerId, subscriptionId);
  const email = purchase?.email ? normalizeEmail(purchase.email) : '';
  if (purchase?.clerk_user_id) {
    const [row] = await readRows('clerk_user_id', purchase.clerk_user_id);
    // The row of an older purchase may record another subscription since.
    const shared = row?.stripe_subscription_id && row.stripe_subscription_id !== subscriptionId;
    return {
      key: shared ? purchaseRowKey(accountIdOfRowKey(purchase.clerk_user_id), subscriptionId) : purchase.clerk_user_id,
      email: row?.email || email,
    };
  }
  if (email) return { key: purchaseRowKey(emailOnlyClerkId(email), subscriptionId), email };

  // Another subscription of a customer we know, or the event came before the checkout's.
  const owner = customerRows[0] ? accountIdOfRowKey(customerRows[0].clerk_user_id) : clerkUserId;
  return owner ? { key: purchaseRowKey(owner, subscriptionId), email: customerRows[0]?.email || '' } : null;
}

async function handleSubscriptionEvent(subscription: any): Promise<void> {
  const priceId = subscription?.items?.data?.[0]?.price?.id || '';
  const productId = idOf(subscription?.items?.data?.[0]?.price?.product);
  let entitlementKeys = splitEntitlements(priceId ? getStripeProductMap()[priceId] || '' : '');
  if (!entitlementKeys.length) entitlementKeys = entitlementsForProduct(productId);

  if (!entitlementKeys.length) {
    console.warn('[stripe webhook] unmapped subscription price:', priceId || '(none)');
    return;
  }

  const status = mapSubscriptionStatus(subscription?.status);
  const customerId = idOf(subscription?.customer);
  const subscriptionId = idOf(subscription?.id) || '';

  if (status !== 'active') {
    // Not paid (yet). It can only end what it gave itself; "pending" gave nothing, or arrives after the payment.
    if (status === 'pending') return;
    for (const row of await readRows('stripe_subscription_id', subscriptionId)) {
      await setEntitlementStatus(row.clerk_user_id, status);
    }
    return;
  }

  const target = await rowForSubscription(
    subscriptionId,
    customerId,
    String(subscription?.metadata?.clerk_user_id || ''),
    entitlementKeys
  );
  if (!target) {
    console.warn('[stripe webhook] no entitlement target for subscription:', subscriptionId);
    return;
  }

  for (const key of entitlementKeys) {
    await grantEntitlement(target.key, target.email, key, 'stripe', {
      stripe_customer_id: customerId || undefined,
      stripe_subscription_id: subscriptionId || undefined,
    });
  }
}

async function revokeForSubscription(event: Stripe.Event): Promise<void> {
  const subscription = event.data.object as Stripe.Subscription;

  // "incomplete" was never paid, so it gave nothing; the event can also arrive after the payment.
  if (
    event.type === 'customer.subscription.updated' &&
    (mapSubscriptionStatus(subscription.status) === 'active' || subscription.status === 'incomplete')
  ) {
    return;
  }

  // Revoke what this subscription granted, and only that:
  //  1. rows recorded with this subscription id;
  //  2. otherwise, unless the price is a known non-SmartVideo price, the
  //     customer's rows that record no subscription (granted before the id was
  //     recorded, they must still not outlive their subscription);
  //  3. otherwise the row the ledger names. Never a row that records another
  //     subscription.
  const subscriptionId = idOf(subscription?.id) || '';
  const customerId = idOf(subscription?.customer);
  let rowKeys = (await readRows('stripe_subscription_id', subscriptionId)).map((row) => row.clerk_user_id);

  if (rowKeys.length === 0) {
    const price = subscription?.items?.data?.[0]?.price;
    const priceId = price?.id || '';
    const mapped = splitEntitlements(getStripeProductMap()[priceId] || '');
    const entitlementKeys = mapped.length > 0 ? mapped : entitlementsForProduct(idOf(price?.product));
    // A present-but-unmapped price identifies a subscription that is not a
    // SmartVideo product. A payload with no price at all is ambiguous, so it
    // keeps the fail-closed customer revocation below.
    if (priceId && entitlementKeys.length === 0) {
      console.warn(
        `[stripe webhook] ${event.type} for an unmapped subscription with no entitlement of its own; nothing revoked:`,
        subscription.id
      );
      return;
    }

    rowKeys = rowsWithoutSubscriptionId(await readRows('stripe_customer_id', customerId), entitlementKeys).map(
      (row) => row.clerk_user_id
    );
    if (rowKeys.length === 0) {
      const purchase = await ledgerPurchaseOfSubscription(customerId, subscriptionId);
      rowKeys = purchase ? await withoutOtherSubscriptions(await rowKeysForPurchases([purchase])) : [];
    }
  }

  if (rowKeys.length === 0) {
    console.warn(`[stripe webhook] no entitlement row matched ${event.type}:`, subscription.id);
    return;
  }
  for (const clerkUserId of rowKeys) await revokeEntitlement({ clerkUserId }, { reason: event.type });
  console.log(`[stripe webhook] revoked ${rowKeys.length} entitlement row(s) for ${event.type}:`, subscription.id);
}

async function routeEvent(event: Stripe.Event): Promise<void> {
  switch (event.type) {
    case 'checkout.session.completed':
      await handleCheckoutSessionCompleted(event);
      return;
    case 'charge.refunded':
    case 'refund.created':
      await handleRefundLike(event.data.object, 'refunded', `${event.type}:${event.id}`);
      return;
    case 'charge.dispute.created':
      await revokeForDispute(event);
      return;
    case 'customer.subscription.created':
      await handleSubscriptionEvent(event.data.object);
      return;
    case 'customer.subscription.updated':
      // Grant on (re)activation — `active` or `trialing`, the same statuses
      // `mapSubscriptionStatus` and the `created` path treat as active, so a
      // trial that is merely updated keeps its access. Any other status must
      // revoke the row even when its price is no longer in the product map — a
      // granted entitlement must not outlive its subscription just because the
      // map changed.
      if (mapSubscriptionStatus((event.data.object as { status?: string }).status) === 'active') {
        await handleSubscriptionEvent(event.data.object);
      } else {
        await revokeForSubscription(event);
      }
      return;
    case 'customer.subscription.deleted':
      await revokeForSubscription(event);
      return;
    default:
      return;
  }
}

export async function POST(req: NextRequest) {
  if (!STRIPE_SECRET_KEY) {
    console.error('[stripe webhook] STRIPE_SECRET_KEY is not configured');
    return NextResponse.json({ error: 'Webhook not configured' }, { status: 500 });
  }

  if (!STRIPE_WEBHOOK_SECRET) {
    console.error('[stripe webhook] STRIPE_WEBHOOK_SECRET is not configured');
    return NextResponse.json({ error: 'Webhook not configured' }, { status: 500 });
  }

  const body = await req.text();
  const signature = req.headers.get('stripe-signature') || '';

  let event: Stripe.Event;
  try {
    event = stripe!.webhooks.constructEvent(body, signature, STRIPE_WEBHOOK_SECRET);
  } catch (err: any) {
    console.error('[stripe webhook] signature verification failed:', err.message);
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  // Payment intents are acknowledged but not processed here; entitlement
  // provisioning is driven by checkout.session.completed.
  if (event.type === 'payment_intent.succeeded') {
    return NextResponse.json({ received: true });
  }

  if (!HANDLED_EVENTS.has(event.type)) {
    return NextResponse.json({ received: true });
  }

  // Idempotency: a re-delivered event id (for example a checkout.session.completed
  // replayed after a refund) is skipped before any grant or revocation runs.
  const claim = await claimWebhookEvent(event);
  if (claim === 'duplicate') {
    console.log('[stripe webhook] duplicate event skipped:', event.id);
    return NextResponse.json({ received: true });
  }

  try {
    await routeEvent(event);
    return NextResponse.json({ received: true });
  } catch (err: any) {
    // Drop the claim so Stripe's retry can reprocess the event.
    await releaseWebhookEvent(event);

    if (err instanceof WebhookStatusError) {
      console.error(`[stripe webhook] rejected ${event.type}:`, err.message);
      return NextResponse.json({ error: err.message }, { status: err.status });
    }

    console.error(`[stripe webhook] failed to process ${event.type}:`, err?.message || err);
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}
