import { pathToFileURL } from 'node:url';
import { claimVerifiedPurchases, emailOnlyClerkId, grantEntitlement, purchaseRowKey, readAccountRows, readPlaceholdersByEmail, readRowsByEmail, readWaitingRows } from '../src/access/resolveAccess';
import { ENTITLEMENTS, isQualifyingStatus } from '../src/access/entitlements';
import { findClerkUserIdByEmail } from '../src/lib/buyerOnboarding';

function normalizeEmail(email) {
  return email.toLowerCase().trim();
}

export async function reconcilePurchasers(purchasers) {
  const result = {
    total: purchasers.length,
    matched: 0,
    granted: 0,
    alreadyEntitled: 0,
    noClerkAccount: 0,
    ended: 0,
    heldElsewhere: 0,
    failed: 0,
    details: [],
  };

  for (const purchaser of purchasers) {
    const normalizedEmail = normalizeEmail(purchaser.email);
    const entitlementKey = purchaser.entitlement || ENTITLEMENTS.SMARTVIDEO_GO;

    try {
      // Only an account that VERIFIED the address may receive the purchase. The `email` column of user_entitlements and app_users
      // is not proof: it can hold an address that was merely typed or listed.
      const owner = await findClerkUserIdByEmail(normalizedEmail);
      if (owner) result.matched += 1;
      else result.noClerkAccount += 1;

      const strict = { throwOnReadError: true };
      const addressKey = emailOnlyClerkId(normalizedEmail);
      const rows = await readWaitingRows(normalizedEmail, strict);
      if (owner) rows.push(...(await readAccountRows(owner, strict)));

      if (rows.some((row) => isQualifyingStatus(row.status) && row.entitlements?.[entitlementKey])) {
        if (owner) await claimVerifiedPurchases(owner, [normalizedEmail], strict);
        result.alreadyEntitled += 1;
        result.details.push({ email: normalizedEmail, status: owner ? 'already_entitled' : 'no_clerk_account', clerkUserId: owner });
        continue;
      }

      // Granting on a row makes it active, so every purchase added here gets a row of its own. One that was refunded or cancelled is
      // never added again: a person has to decide that.
      const rowKey = purchaseRowKey(addressKey, purchaser.stripe_subscription_id || `manual_${entitlementKey}`);
      // Rows added by hand count too, whatever their key, and so do rows of an account that no longer has the address.
      const history = [...rows, ...(await readPlaceholdersByEmail(normalizedEmail, strict)), ...(await readRowsByEmail(normalizedEmail, strict))];
      const samePurchase = history.filter(
        (row) =>
          row.entitlements?.[entitlementKey] ||
          String(row.clerk_user_id).endsWith(rowKey.slice(addressKey.length)) ||
          (purchaser.stripe_subscription_id && row.stripe_subscription_id === purchaser.stripe_subscription_id)
      );
      const ended = samePurchase.some((row) => !isQualifyingStatus(row.status));
      if (!ended && samePurchase.some((row) => String(row.clerk_user_id).startsWith('user_'))) {
        result.heldElsewhere += 1;
        result.details.push({ email: normalizedEmail, status: 'held_elsewhere', clerkUserId: owner });
        continue;
      }
      if (ended) {
        result.ended += 1;
        result.details.push({ email: normalizedEmail, status: 'ended', clerkUserId: owner });
        continue;
      }

      // Without an owner the purchase waits here until an account verifies the address.
      await grantEntitlement(rowKey, normalizedEmail, entitlementKey, 'stripe', {
        stripe_customer_id: purchaser.stripe_customer_id,
        stripe_subscription_id: purchaser.stripe_subscription_id,
      });
      if (owner) await claimVerifiedPurchases(owner, [normalizedEmail], strict);
      result.granted += 1;
      result.details.push({ email: normalizedEmail, status: owner ? 'granted' : 'no_clerk_account', clerkUserId: owner });
    } catch (err) {
      result.failed += 1;
      result.details.push({
        email: normalizedEmail,
        status: 'failed',
        error: err?.message || 'Unknown error',
      });
    }
  }

  return result;
}

async function main() {
  const { NEXT_PUBLIC_SUPABASE_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, CLERK_SECRET_KEY } = process.env;
  if (!(NEXT_PUBLIC_SUPABASE_URL || SUPABASE_URL) || !SUPABASE_SERVICE_ROLE_KEY || !CLERK_SECRET_KEY) {
    console.error('Missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY or CLERK_SECRET_KEY');
    process.exit(1);
  }

  const inputPath = process.argv[2];

  if (!inputPath) {
    console.error('Usage: npx tsx scripts/reconcile-purchasers.mjs <purchasers.json>');
    console.error('Expected JSON format: [{ "email": "...", "stripe_customer_id": "...", "entitlement": "smartvideo_go" }]');
    process.exit(1);
  }

  const { readFile } = await import('node:fs/promises');
  const content = await readFile(inputPath, 'utf-8');
  const purchasers = JSON.parse(content);

  if (!Array.isArray(purchasers)) {
    console.error('Input must be a JSON array of purchasers');
    process.exit(1);
  }

  console.log(`Reconciling ${purchasers.length} purchasers...`);
  const result = await reconcilePurchasers(purchasers);

  console.log('\nReconciliation complete:');
  console.log(`  Total:        ${result.total}`);
  console.log(`  Matched:      ${result.matched}`);
  console.log(`  Granted:      ${result.granted}`);
  console.log(`  Already ent.: ${result.alreadyEntitled}`);
  console.log(`  No Clerk acct:${result.noClerkAccount}`);
  console.log(`  Ended:        ${result.ended}`);
  console.log(`  Other account:${result.heldElsewhere}`);
  console.log(`  Failed:       ${result.failed}`);

  if (result.failed > 0) {
    console.log('\nFailures:');
    result.details
      .filter((d) => d.status === 'failed')
      .forEach((d) => {
        console.log(`  - ${d.email}: ${d.error}`);
      });
  }

  if (result.ended > 0) {
    console.log('\nRefunded or cancelled before, so not added. Check these in Stripe and grant by hand if they bought again:');
    result.details
      .filter((d) => d.status === 'ended')
      .forEach((d) => {
        console.log(`  - ${d.email}`);
      });
  }

  if (result.heldElsewhere > 0) {
    console.log('\nAnother account holds a purchase made with this address, so not added. Check these by hand:');
    result.details
      .filter((d) => d.status === 'held_elsewhere')
      .forEach((d) => {
        console.log(`  - ${d.email}`);
      });
  }

  if (result.noClerkAccount > 0) {
    console.log('\nNo account has verified the address (recorded; it is handed over once one does):');
    result.details
      .filter((d) => d.status === 'no_clerk_account')
      .forEach((d) => {
        console.log(`  - ${d.email}`);
      });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error('Reconciliation failed:', err);
    process.exit(1);
  });
}
