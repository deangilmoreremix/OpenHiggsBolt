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
