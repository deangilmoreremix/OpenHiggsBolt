export const ENTITLEMENTS = {
  SMARTVIDEO_GO: 'smartvideo_go',
  SMARTVIDEO_AI: 'smartvideo_ai',
  SMARTVIDEO_VIRAL: 'smartvideo_viral',
  /** Key the GO-Viral purchase is recorded under in user_entitlements. */
  GO_VIRAL_AI: 'go_viral_ai',
  /** Video Outreach is sold as its own Stripe product; a purchase is recorded under this key. */
  VIDEO_OUTREACH: 'video_outreach',
  /** SmartAgentSDR is sold as its own Stripe product; a purchase is recorded under this key. */
  SMART_AGENT_SDR: 'smart_agent_sdr',
  /** SmartVideo AI Editor is sold as its own add-on; a purchase is recorded under this key. */
  AI_EDITOR: 'ai_editor',
  /** SmartSales AI is sold as its own add-on; a purchase is recorded under this key. */
  SMART_SALES_AI: 'smartsalesai',
  /** SmartSales AI Essentials is sold as its own add-on; a purchase is recorded under this key. */
  SMART_SALES_ESSENTIAL: 'smart_sales_essential',
  /** SmartSales AI Pro is sold as its own add-on; a purchase is recorded under this key. */
  SMART_SALES_PRO: 'smart_sales_pro',
  /** SmartSales AI Advanced is sold as its own add-on; a purchase is recorded under this key. */
  SMART_SALES_ADVANCED: 'smart_sales_advanced',
  /** SmartWarmupAI is sold as its own Stripe product (yearly or monthly). */
  SMART_WARMUP: 'smart_warmup',
  FOUNDERS: 'founders',
} as const;

export type EntitlementKey = typeof ENTITLEMENTS[keyof typeof ENTITLEMENTS];

/** Clerk email that receives full access to every feature (super user). */
export const SUPER_USER_EMAIL = 'deanvideoremix.io@gmail.com';

export function isSuperUserEmail(email: string | null | undefined): boolean {
  return typeof email === 'string' && email.toLowerCase().trim() === SUPER_USER_EMAIL.toLowerCase();
}

export interface UserEntitlements {
  smartvideo_go: boolean;
  smartvideo_ai?: boolean;
  smartvideo_viral?: boolean;
  go_viral_ai?: boolean;
  video_outreach?: boolean;
  smart_agent_sdr?: boolean;
  ai_editor?: boolean;
  smartsalesai?: boolean;
  smart_sales_essential?: boolean;
  smart_sales_pro?: boolean;
  smart_sales_advanced?: boolean;
  smart_warmup?: boolean;
  founders?: boolean;
}

/**
 * Lifecycle status of an entitlement row (user_entitlements.status).
 *
 * - 'preview':  teaser/demo access only; never grants paid functionality.
 * - 'active':   paid and in good standing.
 * - 'lifetime': paid, permanent grant; never expires.
 * - 'pending':  purchase recorded but activation is not confirmed yet
 *               (e.g. an incomplete subscription, or a purchase awaiting
 *               reconciliation).
 * - 'expired':  subscription lapsed / canceled / unpaid.
 * - 'revoked':  refunded, disputed, or administratively removed.
 */
export type EntitlementStatus =
  | 'preview'
  | 'active'
  | 'lifetime'
  | 'pending'
  | 'expired'
  | 'revoked';

/**
 * The only statuses that grant paid functionality. preview / pending /
 * expired / revoked never qualify.
 */
export const QUALIFYING_STATUSES: readonly EntitlementStatus[] = ['active', 'lifetime'];

/**
 * True when a status grants access.
 *
 * Rows created before the status column was populated carry no status at all;
 * undefined / null / '' is tolerated as 'active' so pre-existing buyers keep
 * access. Every other value must be one of QUALIFYING_STATUSES.
 */
export function isQualifyingStatus(status?: string | null): boolean {
  if (status === undefined || status === null || status === '') {
    return true;
  }
  return (QUALIFYING_STATUSES as readonly string[]).includes(status);
}

/**
 * Base SmartVideo GO access: every app except the two paid ones (GO-Viral
 * studio and the reseller apps). Every signed-in Clerk user has it — no
 * purchase and no particular entitlement status is required, so there is no
 * preview mode for these apps.
 */
export function hasSmartVideoGo(_entitlements?: UserEntitlements, _status?: string): boolean {
  return true;
}

/**
 * GO-Viral studio is one of the two gated apps. It needs a paid GO-Viral
 * entitlement with a qualifying status. Purchases are recorded as
 * `go_viral_ai`; `smartvideo_viral` and `founders` also grant it.
 */
export function hasSmartVideoViral(entitlements: UserEntitlements, status?: string): boolean {
  if (!isQualifyingStatus(status)) return false;
  return (
    entitlements.go_viral_ai === true ||
    entitlements.smartvideo_viral === true ||
    entitlements.founders === true
  );
}

/**
 * Video Outreach is sold as its own product. Only a purchase recorded as `video_outreach` with a qualifying
 * status unlocks it: GO-Viral, reseller and founders purchases do not, and base SmartVideo GO access does not.
 * (The super user is handled by the callers, like every other entitlement.)
 */
export function hasVideoOutreach(entitlements: UserEntitlements, status?: string): boolean {
  if (!isQualifyingStatus(status)) return false;
  return entitlements.video_outreach === true;
}

/**
 * SmartAgentSDR is sold as its own product. Only a purchase recorded as `smart_agent_sdr` with a qualifying
 * status unlocks it: no other purchase, and not base SmartVideo GO access, does. (The super user is handled by the callers.)
 */
export function hasSmartAgentSdr(entitlements: UserEntitlements, status?: string): boolean {
  if (!isQualifyingStatus(status)) return false;
  return entitlements.smart_agent_sdr === true;
}

/**
 * SmartVideo AI Editor is sold as its own add-on. Only a purchase recorded as `ai_editor`
 * with a qualifying status unlocks it: no other purchase, and not base SmartVideo GO access,
 * does. (The super user is handled by the callers.)
 */
export function hasAiEditor(entitlements: UserEntitlements, status?: string): boolean {
  if (!isQualifyingStatus(status)) return false;
  return entitlements.ai_editor === true;
}

/**
 * SmartSales AI is free for every signed-in SmartVideo customer: nothing is purchased and no entitlement row is needed.
 * (Callers only reach this for a signed-in user; signed-out visitors never get an access object.) The hosted Advanced AI
 * still runs on the customer's own OpenAI key: free does not mean platform-funded.
 */
export function hasSmartSalesAI(_entitlements: UserEntitlements, _status?: string): boolean {
  return true;
}

/**
 * SmartSales AI Essentials is sold as its own product. Only a purchase recorded
 * as `smart_sales_essential` with a qualifying status unlocks it: no other
 * purchase, and not base SmartVideo GO access, does. (The super user is handled
 * by the callers.)
 */
export function hasSmartSalesEssential(entitlements: UserEntitlements, status?: string): boolean {
  if (!isQualifyingStatus(status)) return false;
  return entitlements.smart_sales_essential === true;
}

/**
 * SmartSales AI Pro is sold as its own product. Only a purchase recorded as
 * `smart_sales_pro` with a qualifying status unlocks it: no other purchase,
 * and not base SmartVideo GO access, does. (The super user is handled by the callers.)
 */
export function hasSmartSalesPro(entitlements: UserEntitlements, status?: string): boolean {
  if (!isQualifyingStatus(status)) return false;
  return entitlements.smart_sales_pro === true;
}

/**
 * SmartSales AI Advanced is sold as its own product. Only a purchase recorded
 * as `smart_sales_advanced` with a qualifying status unlocks it: no other
 * purchase, and not base SmartVideo GO access, does. (The super user is handled by the callers.)
 */
export function hasSmartSalesAdvanced(entitlements: UserEntitlements, status?: string): boolean {
  if (!isQualifyingStatus(status)) return false;
  return entitlements.smart_sales_advanced === true;
}

export interface AccessState {
  clerkUserId: string;
  email: string;
  entitlements: UserEntitlements;
  status: EntitlementStatus | 'inactive';
  source: string;
  hasSmartVideoGo: boolean;
  hasSmartVideoViral: boolean;
  hasVideoOutreach: boolean;
  hasSmartAgentSdr: boolean;
  hasAiEditor: boolean;
  hasSmartSalesAI: boolean;
  hasSmartSalesEssential: boolean;
  hasSmartSalesPro: boolean;
  hasSmartSalesAdvanced: boolean;
  isSuperUser: boolean;
}

export type AccessResult =
  | { state: 'signed_out' }
  | { state: 'authenticated_unpaid'; access: AccessState }
  | { state: 'paid'; access: AccessState };
