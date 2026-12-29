import { createClient } from '@supabase/supabase-js';
import { claimVerifiedPurchases, emailOnlyClerkId, getAccountRow, recordEmailOnlyPurchase } from '../src/access/resolveAccess';
import { ENTITLEMENTS, isQualifyingStatus } from '../src/access/entitlements';
import { findClerkUserIdByEmail } from '../src/lib/buyerOnboarding';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !process.env.CLERK_SECRET_KEY) {
  console.error('Missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY or CLERK_SECRET_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function normalizeEmail(email) {
  return email.toLowerCase().trim();
}

async function reconcilePurchasers(purchasers) {
  const result = {
    total: purchasers.length,
    matched: 0,
    granted: 0,
    alreadyEntitled: 0,
    noClerkAccount: 0,
    ambiguous: 0,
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
      let row;
      if (owner) {
        row = await getAccountRow(owner);
      } else {
        const { data, error } = await supabase
          .from('user_entitlements')
          .select('*')
          .eq('clerk_user_id', emailOnlyClerkId(normalizedEmail))
          .maybeSingle();
        if (error) throw error;
        row = data;
      }

      if (owner) result.matched += 1;
      else result.noClerkAccount += 1;

      if (row && isQualifyingStatus(row.status) && row.entitlements?.[entitlementKey]) {
        result.alreadyEntitled += 1;
        result.details.push({ email: normalizedEmail, status: owner ? 'already_entitled' : 'no_clerk_account', clerkUserId: owner });
        continue;
      }

      // Without an owner the purchase waits here until an account verifies the address.
      await recordEmailOnlyPurchase(normalizedEmail, entitlementKey, {
        stripe_customer_id: purchaser.stripe_customer_id,
        stripe_subscription_id: purchaser.stripe_subscription_id,
      });
      if (owner) await claimVerifiedPurchases(owner, [normalizedEmail], { throwOnReadError: true });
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
  console.log(`  Ambiguous:    ${result.ambiguous}`);
  console.log(`  Failed:       ${result.failed}`);

  if (result.failed > 0) {
    console.log('\nFailures:');
    result.details
      .filter((d) => d.status === 'failed')
      .forEach((d) => {
        console.log(`  - ${d.email}: ${d.error}`);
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

main().catch((err) => {
  console.error('Reconciliation failed:', err);
  process.exit(1);
});
