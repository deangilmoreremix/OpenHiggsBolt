import type Stripe from 'stripe';
import { currentUser } from '@clerk/nextjs/server';

/**
 * `{ customer_email }` for a signed-in buyer's Stripe checkout: their primary address, when verified. Stripe then fills it in and locks
 * it, so the receipt and the purchase carry the account's own address. Empty (Stripe asks) for a guest, or when Clerk cannot say.
 */
export async function checkoutEmailParam(clerkUserId: string | null): Promise<{ customer_email?: string }> {
  if (!clerkUserId) return {};
  try {
    const user = await currentUser();
    if (user?.id !== clerkUserId) return {};
    const primary = user.emailAddresses?.find((e) => e.id === user.primaryEmailAddressId);
    if (primary?.verification?.status !== 'verified' || !primary.emailAddress) return {};
    return { customer_email: primary.emailAddress };
  } catch {
    return {};
  }
}

/** Creates the checkout with the buyer's address filled in, or without it when Stripe does not accept that address. */
export async function createCheckoutSession(
  stripe: Stripe,
  clerkUserId: string | null,
  params: Stripe.Checkout.SessionCreateParams
): Promise<Stripe.Checkout.Session> {
  const email = await checkoutEmailParam(clerkUserId);
  try {
    return await stripe.checkout.sessions.create({ ...params, ...email });
  } catch (err) {
    const { code, param } = (err ?? {}) as { code?: unknown; param?: unknown };
    if (!email.customer_email || (param !== 'customer_email' && code !== 'email_invalid')) throw err;
    return stripe.checkout.sessions.create(params);
  }
}
