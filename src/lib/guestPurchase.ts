import { claimVerifiedPurchases, grantEntitlement, readAccountRows } from '@/access/resolveAccess';
import { findClerkUserIdByEmail, inviteBuyer } from '@/lib/buyerOnboarding';

/**
 * A purchase made without signing in. It is first saved on an email placeholder row (`rowKey`: the address and the checkout), so it cannot be lost, then moved to the account
 * that verified the email. Without such an account it waits there, and the buyer is invited to create one.
 * Returns the account that received it, or null while it waits.
 */
export async function grantGuestPurchase(
  rowKey: string,
  email: string,
  entitlementKeys: string[],
  stripeIds: { stripe_customer_id?: string; stripe_subscription_id?: string } = {}
): Promise<string | null> {
  // One write: the row can be claimed as soon as it exists, so it must hold everything paid for from the start.
  await grantEntitlement(rowKey, email, entitlementKeys, 'stripe', stripeIds);

  let owner: string | null = null;
  try {
    owner = await findClerkUserIdByEmail(email);
  } catch (err) {
    // The purchase waits; the owner receives it the next time their access is checked.
    console.warn('[guestPurchase] Clerk user lookup failed:', err instanceof Error ? err.message : err);
  }
  if (owner) {
    await claimVerifiedPurchases(owner, [email]);
    // A claim that failed leaves the purchase waiting; the next access check tries again.
    // If it cannot be read back, the account is not known to hold it.
    const stillWaiting = await readAccountRows(rowKey, { throwOnReadError: true }).catch(() => null);
    return stillWaiting?.length === 0 ? owner : null;
  }

  await inviteBuyer(email, entitlementKeys);
  return null;
}
