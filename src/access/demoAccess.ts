import type { AccessResult } from '@/access/entitlements';

/**
 * Dev-only "demo access" used ONLY to record product demo videos locally.
 * It reports a signed-in, fully entitled user so entitlement-gated studios render
 * (Thumbnail, Storyboard, Design Agent, Brand Studio, GO-Viral, Personalize).
 *
 * ALL must hold, otherwise it is off:
 *   1. NODE_ENV === 'development'
 *   2. NEXT_PUBLIC_E2E_DEMO_ACCESS === 'true'   (explicit opt-in, inlined at dev start)
 *   3. cookie __e2e_auth_bypass === '1'
 *   4. hostname is localhost / 127.0.0.1 / [::1]
 * It never touches the server: API routes still authenticate with Clerk themselves
 * (the demo recorder mocks them), so it cannot grant real access in any deployment.
 */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

export function isDemoAccessAllowed(input: {
  nodeEnv?: string;
  flag?: string;
  cookie?: string;
  hostname?: string;
}): boolean {
  const { nodeEnv, flag, cookie, hostname } = input || {};
  if (nodeEnv !== 'development') return false;
  if (flag !== 'true') return false;
  if (typeof hostname !== 'string' || !LOCAL_HOSTS.has(hostname.toLowerCase())) return false;
  return /(?:^|;\s*)__e2e_auth_bypass=1(?:;|$)/.test(cookie || '');
}

export function isDemoAccessInBrowser(): boolean {
  if (typeof window === 'undefined') return false;
  return isDemoAccessAllowed({
    nodeEnv: process.env.NODE_ENV,
    flag: process.env.NEXT_PUBLIC_E2E_DEMO_ACCESS,
    cookie: document.cookie,
    hostname: window.location.hostname,
  });
}

export const DEMO_ACCESS_RESULT: AccessResult = {
  state: 'paid',
  access: {
    clerkUserId: 'demo-user',
    email: 'demo@example.com',
    entitlements: { smartvideo_go: true, smartvideo_viral: true, go_viral_ai: true, video_outreach: true, smart_agent_sdr: true, smartsalesai: true },
    status: 'active',
    source: 'demo',
    hasSmartVideoGo: true,
    hasSmartVideoViral: true,
    hasVideoOutreach: true,
    hasSmartAgentSdr: true,
    hasSmartSalesAI: true,
    isSuperUser: false,
  },
} as AccessResult;
