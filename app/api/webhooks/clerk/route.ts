import { NextRequest, NextResponse } from 'next/server';
import { verifyWebhook } from '@clerk/nextjs/webhooks';
import { syncUserFromClerk } from '../../../../src/lib/tenantSync';
import { getSupabaseAdmin } from '../../../../src/lib/supabaseServer';
import { accountIdOfRowKey, emailOnlyClerkId, isClaimedRowKey, purchaseRowKey, readAccountRows } from '@/access/resolveAccess';

export const dynamic = "force-dynamic";

export const runtime = 'nodejs';

function check(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

async function deleteAccountData(userId: string): Promise<void> {
  const supabase = getSupabaseAdmin();

  // Guest purchases the account had claimed belong to their address again, so a renewal reaches the next account that verifies it.
  // Each keeps a key of its own: a late refund must not end another purchase that waits under the same address.
  const { data: purchases, error } = await supabase.from('user_purchases').select('*').like('clerk_user_id', `${userId}#%`);
  check(error);
  for (const purchase of purchases || []) {
    // "_" in the pattern matches any character, so it can find other accounts.
    if (accountIdOfRowKey(purchase.clerk_user_id) !== userId || !isClaimedRowKey(purchase.clerk_user_id)) continue;
    const key = purchaseRowKey(emailOnlyClerkId(purchase.email), purchase.stripe_session_id || purchase.id);
    check((await supabase.from('user_purchases').update({ clerk_user_id: key, updated_at: new Date().toISOString() }).eq('id', purchase.id)).error);
  }

  const rows = await readAccountRows(userId, { throwOnReadError: true });
  if (rows.length > 0) check((await supabase.from('user_entitlements').delete().in('id', rows.map((row) => row.id))).error);
  check((await supabase.from('app_users').delete().eq('clerk_user_id', userId)).error);
}

export async function POST(req: NextRequest) {
  let event;
  try {
    event = await verifyWebhook(req, {
      signingSecret:
        process.env.CLERK_WEBHOOK_SIGNING_SECRET ?? process.env.CLERK_WEBHOOK_SECRET,
    });
  } catch (err) {
    console.error('[clerk webhook] verification failed', err);
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  const { type, data } = event;

  if (type === 'user.created' || type === 'user.updated') {
    const primary = data.email_addresses.find(
      (e: { id: string }) => e.id === data.primary_email_address_id
    );
    const email = primary?.email_address ?? data.email_addresses[0]?.email_address ?? null;
    try {
      await syncUserFromClerk(
        data.id,
        email,
        data.first_name ?? null,
        data.last_name ?? null,
        data.image_url ?? null
      );
    } catch (err) {
      console.error('[clerk webhook] sync failed', err);
      return NextResponse.json({ error: 'Sync failed' }, { status: 500 });
    }
  }

  if (type === 'user.deleted' && data.id) {
    try {
      await deleteAccountData(data.id);
    } catch (err) {
      // Clerk sends the event again; every step can be repeated.
      console.error('[clerk webhook] delete failed', err);
      return NextResponse.json({ error: 'Delete failed' }, { status: 500 });
    }
  }

  return NextResponse.json({ ok: true });
}

