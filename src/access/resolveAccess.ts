import { auth, currentUser } from '@clerk/nextjs/server';
import { getSupabaseAdmin } from '@/lib/supabaseServer';
import {
  hasSmartVideoGo,
  hasSmartVideoViral,
  hasVideoOutreach,
  hasSmartAgentSdr,
  hasSmartSalesAI,
  hasAiEditor,
  hasSmartSalesEssential,
  hasSmartSalesPro,
  hasSmartSalesAdvanced,
  isSuperUserEmail,
  isQualifyingStatus,
  type AccessState,
  type AccessResult,
  type EntitlementStatus,
  type UserEntitlements,
} from './entitlements';

export const EMAIL_ONLY_CLERK_ID_PREFIX = 'email:';

export function emailOnlyClerkId(email: string): string {
  return `${EMAIL_ONLY_CLERK_ID_PREFIX}${email.toLowerCase().trim()}`;
}

export function isEmailOnlyClerkId(clerkUserId: string | null | undefined): boolean {
  return typeof clerkUserId === 'string' && clerkUserId.startsWith(EMAIL_ONLY_CLERK_ID_PREFIX);
}

/**
 * Who a `user_entitlements` row belongs to is decided by its `clerk_user_id`, never by its `email` (that column is not unique, and
 * holds whatever was typed at Stripe):
 *   user_x#<id>     one purchase of the account. <id> is the Stripe subscription, else the checkout session, of a purchase made while
 *                   signed in; or the row id of a guest purchase the account claimed.
 *   user_x          the account's own row: rows from before purchases had rows of their own, and grants by hand
 *   email:<address>#<checkout session> a guest purchase, waiting for the account that verifies the address
 *   email:<address> the same, from before purchases had rows of their own, or added by hand
 * Each purchase has a row to itself because a row has one status and one Stripe customer/subscription: ending, refunding or renewing
 * one must never change another. Anybody can pay with somebody's address and then ask for the money back.
 * `user_purchases.clerk_user_id` holds the key of the row the purchase is on.
 */
const LINKED_ROW_SEPARATOR = '#';

/** The row key of one purchase: of an account, or waiting under an address. `purchaseId`: its Stripe subscription, else its checkout session. */
export function purchaseRowKey(ownerKey: string, purchaseId: string): string {
  return `${ownerKey}${LINKED_ROW_SEPARATOR}${purchaseId}`;
}

/** Whether this is the key of a guest purchase that an account claimed, not of one made while signed in. */
export function isClaimedRowKey(rowKey: string | null | undefined): boolean {
  const [account, id] = String(rowKey || '').split(LINKED_ROW_SEPARATOR);
  return Boolean(id) && !isEmailOnlyClerkId(account) && !/^(sub|cs)_/.test(id);
}

/** The Clerk user id in an account's own or linked row key. */
export function accountIdOfRowKey(rowKey: string): string {
  return isEmailOnlyClerkId(rowKey) ? rowKey : rowKey.split(LINKED_ROW_SEPARATOR)[0];
}

/**
 * The addresses Clerk has VERIFIED for the signed-in user. These decide the super user and who owns a purchase made by email, and
 * anyone can add an address they do not own to their account, where it stays unverified.
 */
async function getVerifiedEmailsForUser(userId: string): Promise<string[]> {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser || clerkUser.id !== userId) {
      return [];
    }
    return (clerkUser.emailAddresses || [])
      .filter((entry) => entry?.verification?.status === 'verified')
      .map((entry) => entry.emailAddress)
      .filter((email): email is string => Boolean(email && email.trim()));
  } catch {
    return [];
  }
}

/** By default a failed read counts as "no row". A caller that must not mistake an outage for "not bought" asks to be told. */
type ReadOptions = { throwOnReadError?: boolean };

function checkRead(error: { message: string } | null, { throwOnReadError }: ReadOptions): void {
  if (error && throwOnReadError) throw new Error(`user_entitlements read failed: ${error.message}`);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- rows come from an untyped client
type EntitlementRow = Record<string, any>;

/** The row with this key and the ones linked to it (`<key>#...`). For an account id: its own row and the guest purchases it claimed. */
export async function readAccountRows(key: string, options: ReadOptions = {}): Promise<EntitlementRow[]> {
  const { data, error } = await getSupabaseAdmin().from('user_entitlements').select('*').like('clerk_user_id', `${key}%`);
  checkRead(error, options);
  // The pattern finds too much: longer ids, and "_" (part of every Clerk id) matches any character.
  return ((data || []) as EntitlementRow[]).filter(
    (row) => row.clerk_user_id === key || String(row.clerk_user_id).startsWith(`${key}${LINKED_ROW_SEPARATOR}`)
  );
}

/** The rows with this (normalized) address in their `email` that are no account's. The key of a row added by hand can be anything. */
export async function readPlaceholdersByEmail(address: string, options: ReadOptions = {}): Promise<EntitlementRow[]> {
  const { data, error } = await getSupabaseAdmin().from('user_entitlements').select('*').ilike('email', address);
  checkRead(error, options);
  // The pattern finds too much: "_" and "%" are allowed in an address.
  return ((data || []) as EntitlementRow[]).filter(
    (row) => !String(row.clerk_user_id).startsWith('user_') && String(row.email).toLowerCase().trim() === address
  );
}

/** Every row that carries a (normalized) address, an account's own included. For checks a person reviews, never for access. */
export async function readRowsByEmail(address: string, options: ReadOptions = {}): Promise<EntitlementRow[]> {
  const { data, error } = await getSupabaseAdmin().from('user_entitlements').select('*').ilike('email', address);
  checkRead(error, options);
  return ((data || []) as EntitlementRow[]).filter((row) => String(row.email).toLowerCase().trim() === address);
}

/**
 * The rows of guest purchases waiting under a (normalized) address. Our own keys carry it. A row added by hand may have any key: when
 * that names no address, the row's `email` does. A key with another address wins over the `email`, so such a row is not found here.
 */
export async function readWaitingRows(address: string, options: ReadOptions = {}): Promise<EntitlementRow[]> {
  const byKey = await readAccountRows(emailOnlyClerkId(address), options);
  const byHand = (await readPlaceholdersByEmail(address, options)).filter((row) => {
    const key = String(row.clerk_user_id);
    if (byKey.some((known) => known.id === row.id)) return false;
    return !key.includes('@') || [address, emailOnlyClerkId(address)].includes(key.toLowerCase().trim());
  });
  return [...byKey, ...byHand];
}

/** What the rows give together. A row that is refunded, cancelled or pending adds nothing to the others. */
function combineRows(userId: string, rows: EntitlementRow[]): EntitlementRow | null {
  const base = rows.find((row) => row.clerk_user_id === userId) || rows[0];
  const qualifying = rows.filter((row) => isQualifyingStatus(row.status));
  if (!base || qualifying.length === 0) return base || null;
  return {
    ...base,
    clerk_user_id: userId,
    status: qualifying.includes(base) ? base.status : qualifying[0].status,
    entitlements: Object.assign({}, ...qualifying.map((row) => row.entitlements || {})),
  };
}

/**
 * Moves the guest purchases waiting under these addresses to the account, and returns the moved rows. ONLY pass addresses that
 * Clerk says this account has VERIFIED. A purchase that is refunded, cancelled or still pending stays where it is, so claiming can
 * never revive it; if it becomes active again, the next call moves it. Safe to repeat and to run twice at once.
 */
export async function claimVerifiedPurchases(
  userId: string,
  verifiedEmails: string[],
  options: ReadOptions = {}
): Promise<EntitlementRow[]> {
  const addresses = [...new Set(verifiedEmails.map((email) => email.toLowerCase().trim()).filter(Boolean))];
  if (addresses.length === 0) return [];

  const waiting = (await Promise.all(addresses.map((address) => readWaitingRows(address, options))))
    .flat()
    .filter((row) => isQualifyingStatus(row.status));
  if (waiting.length === 0) return [];

  const supabase = getSupabaseAdmin();
  const claimed: EntitlementRow[] = [];
  for (const row of waiting) {
    // Never the account's own row: a stranger may have paid for this, and its refund must not end anything else.
    const target = purchaseRowKey(userId, row.id);
    const moveLedger = (from: string | null, to: string | null) =>
      supabase.from('user_purchases').update({ clerk_user_id: to, updated_at: new Date().toISOString() }).eq('clerk_user_id', from);

    // A refund or cancellation finds the row through the ledger, so the two move together. The ledger goes first: if it cannot move,
    // the row stays waiting and the next check tries again.
    const { error: ledgerError } = await moveLedger(row.clerk_user_id, target);
    if (ledgerError) {
      console.error('[claimVerifiedPurchases] ledger update failed:', ledgerError);
      if (options.throwOnReadError) throw new Error(`user_purchases update failed: ${ledgerError.message}`);
      continue;
    }

    const { error } = await supabase
      .from('user_entitlements')
      .update({ clerk_user_id: target, updated_at: new Date().toISOString() })
      .eq('id', row.id)
      .eq('clerk_user_id', row.clerk_user_id);
    if (error) {
      console.error('[claimVerifiedPurchases] failed:', error);
      const { error: undoError } = await moveLedger(target, row.clerk_user_id);
      if (undoError) console.error('[claimVerifiedPurchases] could not move the ledger back:', undoError);
      if (options.throwOnReadError) throw new Error(`user_entitlements update failed: ${error.message}`);
      continue;
    }

    claimed.push({ ...row, clerk_user_id: target });
  }
  return claimed;
}

/** Everything the account may use, after claiming what waits under its verified addresses. */
async function resolveAccountRow(userId: string, verifiedEmails: string[], options: ReadOptions = {}): Promise<EntitlementRow | null> {
  await claimVerifiedPurchases(userId, verifiedEmails, options);
  return combineRows(userId, await readAccountRows(userId, options));
}

/** resolveAccountRow for a caller that only has the user id. */
export async function getAccountRow(userId: string): Promise<EntitlementRow | null> {
  return resolveAccountRow(userId, await getVerifiedEmailsForUser(userId));
}

export async function resolveSmartVideoAccess(): Promise<AccessResult> {
  const { userId } = await auth();

  if (!userId) {
    return { state: 'signed_out' };
  }

  // Super user bypass: deanvideoremix.io@gmail.com gets full access to
  // everything (SmartVideo GO + go-ai-viral + reseller).
  const verifiedEmails = await getVerifiedEmailsForUser(userId);
  const isSuperUser = verifiedEmails.some((email) => isSuperUserEmail(email));

  const data = await resolveAccountRow(userId, verifiedEmails);

  const entitlements = (data?.entitlements || {}) as UserEntitlements;
  const status = data?.status || 'inactive';
  const email = data?.email || '';

  // Every signed-in Clerk user gets base SmartVideo GO access by default.
  // A purchased row only needs to confirm it; it is never required.
  const baseAccess = isSuperUser || hasSmartVideoGo(entitlements, data?.status);

  // GO-Viral requires a paid go_viral_ai / smartvideo_viral entitlement (or super user).
  const viralAccess = isSuperUser || hasSmartVideoViral(entitlements, data?.status);

  // Video Outreach needs its own purchase (a `video_outreach` entitlement with a qualifying status).
  const outreachAccess = isSuperUser || hasVideoOutreach(entitlements, data?.status);
  const smartAgentSdrAccess = isSuperUser || hasSmartAgentSdr(entitlements, data?.status);
  // SmartSales AI is free for every signed-in customer (no purchase, no entitlement row).
  const smartSalesAiAccess = isSuperUser || hasSmartSalesAI(entitlements, data?.status);

  const hasAccess = baseAccess;

  return {
    state: hasAccess ? 'paid' : 'authenticated_unpaid',
    access: {
      clerkUserId: userId,
      email,
      entitlements,
      status,
      source: data?.source || 'manual',
      hasSmartVideoGo: baseAccess,
      hasSmartVideoViral: viralAccess,
      hasVideoOutreach: outreachAccess,
      hasSmartAgentSdr: smartAgentSdrAccess,
      hasSmartSalesAI: smartSalesAiAccess,
      hasAiEditor: isSuperUser || hasAiEditor(entitlements, data?.status),
      hasSmartSalesEssential: isSuperUser || hasSmartSalesEssential(entitlements, data?.status),
      hasSmartSalesPro: isSuperUser || hasSmartSalesPro(entitlements, data?.status),
      hasSmartSalesAdvanced: isSuperUser || hasSmartSalesAdvanced(entitlements, data?.status),
      isSuperUser,
    },
  };
}

export async function resolveSmartVideoAccessForUser(
  clerkUserId: string,
  options: ReadOptions = {}
): Promise<AccessState | null> {
  // Super user bypass via Clerk-verified email.
  const verifiedEmails = await getVerifiedEmailsForUser(clerkUserId);
  const isSuperUser = verifiedEmails.some((email) => isSuperUserEmail(email));

  const data = await resolveAccountRow(clerkUserId, verifiedEmails, options);

  const entitlements = (data?.entitlements || {}) as UserEntitlements;
  const status = data?.status || 'inactive';
  const email = data?.email || '';

  // Every signed-in Clerk user gets base SmartVideo GO access by default.
  const baseAccess = isSuperUser || hasSmartVideoGo(entitlements, data?.status);
  const viralAccess = isSuperUser || hasSmartVideoViral(entitlements, data?.status);
  const outreachAccess = isSuperUser || hasVideoOutreach(entitlements, data?.status);
  const smartAgentSdrAccess = isSuperUser || hasSmartAgentSdr(entitlements, data?.status);
  // SmartSales AI is free for every signed-in customer (no purchase, no entitlement row).
  const smartSalesAiAccess = isSuperUser || hasSmartSalesAI(entitlements, data?.status);

  return {
    clerkUserId,
    email,
    entitlements,
    status,
    source: data?.source || 'manual',
    hasSmartVideoGo: baseAccess,
    hasSmartVideoViral: viralAccess,
    hasVideoOutreach: outreachAccess,
    hasSmartAgentSdr: smartAgentSdrAccess,
    hasSmartSalesAI: smartSalesAiAccess,
    hasAiEditor: isSuperUser || hasAiEditor(entitlements, data?.status),
    hasSmartSalesEssential: isSuperUser || hasSmartSalesEssential(entitlements, data?.status),
    hasSmartSalesPro: isSuperUser || hasSmartSalesPro(entitlements, data?.status),
    hasSmartSalesAdvanced: isSuperUser || hasSmartSalesAdvanced(entitlements, data?.status),
    isSuperUser,
  };
}

/**
 * Adds one or more entitlements to one row, named by its key, in a single write. `email` is only written on a new row: it can be an address typed at Stripe, so it
 * never decides which row is used and never replaces the address of an existing one.
 */
export async function grantEntitlement(
  clerkUserId: string,
  email: string,
  entitlementKey: string | string[],
  source: string = 'manual',
  metadata?: Record<string, any>
): Promise<void> {
  const supabase = getSupabaseAdmin();

  const normalizedEmail = email.toLowerCase().trim();

  const { data: existing, error: readError } = await supabase
    .from('user_entitlements')
    .select('*')
    .eq('clerk_user_id', clerkUserId)
    .maybeSingle();
  // Writing without knowing what the row holds would erase the buyer's other purchases.
  if (readError) {
    console.error('[grantEntitlement] read failed:', readError);
    throw new Error('Failed to grant entitlement');
  }

  const currentEntitlements = (existing?.entitlements || {}) as Record<string, boolean>;
  for (const key of [entitlementKey].flat()) currentEntitlements[key] = true;

  const payload: any = {
    clerk_user_id: clerkUserId,
    email: existing?.email || normalizedEmail,
    entitlements: currentEntitlements,
    // A lifetime grant stays one, whatever is added to its row.
    status: existing?.status === 'lifetime' ? 'lifetime' : 'active',
    source,
    updated_at: new Date().toISOString(),
  };

  if (metadata?.stripe_customer_id) payload.stripe_customer_id = metadata.stripe_customer_id;
  if (metadata?.stripe_subscription_id) payload.stripe_subscription_id = metadata.stripe_subscription_id;

  const { error } = await supabase
    .from('user_entitlements')
    .upsert(payload, { onConflict: 'clerk_user_id' });

  if (error) {
    console.error('[grantEntitlement] failed:', error);
    throw new Error('Failed to grant entitlement');
  }
}

export interface RevokeEntitlementLocator {
  clerkUserId?: string;
  email?: string;
  stripeCustomerId?: string;
  /**
   * When set, only rows granted by THIS subscription are revoked. A
   * subscription event must not revoke an independent lifetime purchase or a
   * different subscription that happens to share the customer or user.
   */
  stripeSubscriptionId?: string;
}

export interface RevokeEntitlementResult {
  revoked: boolean;
  matched: number;
  reason: string;
}

// Revocation is a status flip, never a delete: the row (and the entitlements the
// user originally bought) is kept for history, while `status: 'inactive'` makes
// hasSmartVideoGo() resolve false for every paid check.
export async function revokeEntitlement(
  locator: RevokeEntitlementLocator,
  options: { reason?: string } = {}
): Promise<RevokeEntitlementResult> {
  const supabase = getSupabaseAdmin();
  const reason = options.reason || 'revoked';

  const matches = new Map<string, { id: string }>();

  // Narrow every lookup to the subscription's own rows when one is given.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the query builder type is not exported
  const scoped = (query: any) =>
    locator.stripeSubscriptionId
      ? query.eq('stripe_subscription_id', locator.stripeSubscriptionId)
      : query;

  const collect = (rows: { id: string }[] | null) => {
    for (const row of rows || []) {
      if (row?.id) matches.set(String(row.id), row);
    }
  };

  if (locator.clerkUserId) {
    const { data } = await scoped(
      supabase
        .from('user_entitlements')
        .select('id')
        .eq('clerk_user_id', locator.clerkUserId)
    );
    collect(data);
  }

  if (locator.email) {
    const { data } = await scoped(
      supabase
        .from('user_entitlements')
        .select('id')
        .eq('email', locator.email.toLowerCase().trim())
    );
    collect(data);
  }

  if (locator.stripeCustomerId) {
    const { data } = await scoped(
      supabase
        .from('user_entitlements')
        .select('id')
        .eq('stripe_customer_id', locator.stripeCustomerId)
    );
    collect(data);
  }

  const ids = Array.from(matches.keys());
  if (ids.length === 0) {
    return { revoked: false, matched: 0, reason };
  }

  const { error } = await supabase
    .from('user_entitlements')
    .update({ status: 'inactive', updated_at: new Date().toISOString() })
    .in('id', ids);

  if (error) {
    console.error('[revokeEntitlement] failed:', error);
    throw new Error('Failed to revoke entitlement');
  }

  return { revoked: true, matched: ids.length, reason };
}

/** Sets the lifecycle status of an entitlement row (idempotent). */
export async function setEntitlementStatus(
  clerkUserId: string,
  status: EntitlementStatus
): Promise<void> {
  const supabase = getSupabaseAdmin();

  // Never downgrade a row that already holds a permanent grant
  // (smartvideo_go or founders). Subscription refunds and
  // non-active subscription events would otherwise flip status to
  // 'expired'/'revoked' on every Stripe event, revoking access
  // for paid users on a recurring basis.
  const { data: current } = await supabase
    .from('user_entitlements')
    .select('entitlements')
    .eq('clerk_user_id', clerkUserId)
    .maybeSingle();
  const ents = current?.entitlements as Record<string, boolean> | undefined;
  const isPermanent = ents?.smartvideo_go === true || ents?.founders === true;
  const qualifying = status === 'active' || status === 'lifetime';
  if (isPermanent && !qualifying) return;

  const { error } = await supabase
    .from('user_entitlements')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('clerk_user_id', clerkUserId);

  if (error) {
    console.error('[setEntitlementStatus] failed:', error);
    throw new Error('Failed to update entitlement status');
  }
}

export async function restoreAccessByEmail(clerkUserId: string, email: string): Promise<{
  status: 'restored' | 'not_found' | 'already_active' | 'error';
  message?: string;
}> {
  const normalizedEmail = email.toLowerCase().trim();

  const { userId } = await auth();
  if (!userId || userId !== clerkUserId) {
    return { status: 'error', message: 'Unauthorized.' };
  }

  const verifiedEmails = await getVerifiedEmailsForUser(clerkUserId);
  const normalizedVerified = verifiedEmails.map((e) => e.toLowerCase().trim());
  if (!normalizedVerified.includes(normalizedEmail)) {
    return { status: 'error', message: 'You can only restore access for one of your own verified emails.' };
  }

  try {
    const claimed = await claimVerifiedPurchases(clerkUserId, [normalizedEmail], { throwOnReadError: true });
    const hasBase = claimed.some((row) => row.entitlements?.smartvideo_go === true || row.entitlements?.founders === true);
    if (claimed.length > 0 && !hasBase) {
      return { status: 'restored', message: 'Access restored successfully.' };
    }
    const rows = claimed.length > 0 ? claimed : await readAccountRows(clerkUserId, { throwOnReadError: true });
    if (rows.some((row) => isQualifyingStatus(row.status))) {
      return { status: 'already_active', message: 'Access already active.' };
    }
  } catch (err) {
    console.error('[restoreAccessByEmail] failed:', err);
    return { status: 'error', message: 'Failed to restore access.' };
  }

  // A row of another account is never moved, even when it carries this address: the address may only have been typed at checkout.
  return {
    status: 'not_found',
    message: 'No active purchase found for this email. If you paid with it, please contact support.',
  };
}
