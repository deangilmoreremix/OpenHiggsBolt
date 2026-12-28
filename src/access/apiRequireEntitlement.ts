import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { resolveSmartVideoAccessForUser } from '@/access/resolveAccess';
import {
  ENTITLEMENTS,
  type AccessState,
  type EntitlementKey,
} from '@/access/entitlements';

export type EntitlementCheckResult =
  | { allowed: true }
  | { allowed: false; status: 401 }
  | { allowed: false; status: 403; entitlement: string };

function checkEntitlementKey(entitlementKey: EntitlementKey | string, access: AccessState | null): boolean {
  if (!access) return false;

  // Super user bypasses every entitlement check.
  if (access.isSuperUser) return true;

  switch (entitlementKey) {
    case ENTITLEMENTS.SMARTVIDEO_GO:
      // Base SmartVideo GO access is granted to every signed-in Clerk user
      // by default; hasSmartVideoGo already reflects this.
      return access.hasSmartVideoGo;
    case ENTITLEMENTS.SMARTVIDEO_VIRAL:
    case ENTITLEMENTS.GO_VIRAL_AI:
      return access.hasSmartVideoViral;
    case ENTITLEMENTS.VIDEO_OUTREACH:
      // Sold separately: only a qualifying video_outreach purchase (or the super user, handled above).
      return access.hasVideoOutreach === true;
    case ENTITLEMENTS.SMART_AGENT_SDR:
      // Sold separately: only a qualifying smart_agent_sdr purchase (or the super user, handled above).
      return access.hasSmartAgentSdr === true;
    case ENTITLEMENTS.SMART_SALES_AI:
      // Free for every signed-in customer: no purchase needed.
      return true;
    case ENTITLEMENTS.AI_EDITOR:
      // Sold separately: only a qualifying ai_editor purchase (or the super user, handled above).
      return access.hasAiEditor === true;
    case ENTITLEMENTS.SMARTVIDEO_AI:
      return access.entitlements.smartvideo_ai === true;
    case ENTITLEMENTS.FOUNDERS:
      return access.entitlements.founders === true;
    default:
      // Unknown keys fall back to checking the entitlements blob directly.
      return (access.entitlements as unknown as Record<string, boolean>)[entitlementKey] === true;
  }
}

export async function requireApiEntitlement(entitlementKey: string): Promise<EntitlementCheckResult> {
  const { userId } = await auth();

  if (!userId) {
    return { allowed: false, status: 401 };
  }

  return requireApiEntitlementForUser(entitlementKey, userId);
}

/** The same check for a user id that is already verified by other means (the Postmill agent actor token subject). Never pass a request-supplied id. */
export async function requireApiEntitlementForUser(entitlementKey: string, userId: string): Promise<EntitlementCheckResult> {
  const access = await resolveSmartVideoAccessForUser(userId);

  if (!checkEntitlementKey(entitlementKey as EntitlementKey, access)) {
    return { allowed: false, status: 403, entitlement: entitlementKey };
  }

  return { allowed: true };
}

export function entitlementForbiddenResponse(entitlement: string) {
  return NextResponse.json(
    {
      error: 'PAYMENT_REQUIRED',
      entitlement,
      upgradeRequired: true,
    },
    { status: 403 }
  );
}
