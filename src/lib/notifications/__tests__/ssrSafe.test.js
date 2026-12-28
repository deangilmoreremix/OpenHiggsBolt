// The notification layer was reverted once (#395) because mounting NotificationProvider in app/layout.js evaluated the
// Supabase browser client at import time and every server render 502'd when NEXT_PUBLIC_SUPABASE_* was unset.
// These tests pin the fix: importing the layer must not need the env; only actually calling the client may.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@clerk/nextjs', () => ({ useAuth: () => ({ isLoaded: true, isSignedIn: false }), useClerk: () => ({}), useUser: () => ({ user: null }) }))

// next.config.mjs resolves '@/components/*' into src/components too; the vitest alias map does not, so stand in for the provider's one sibling import.
vi.mock('@/components/notifications/BadgeManager', () => ({ setBadge: () => {} }))

const KEYS = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY']
let saved
beforeEach(() => { saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]])); KEYS.forEach((k) => delete process.env[k]); vi.resetModules() })
afterEach(() => { KEYS.forEach((k) => { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k] }) })

describe('notification layer imports without Supabase env (server render safety)', () => {
  it('imports the provider, the realtime sync and the generation hooks without touching the client', async () => {
    await expect(import('../../../components/NotificationProvider')).resolves.toBeTruthy()
    await expect(import('@/lib/notifications/supabaseSync')).resolves.toBeTruthy()
    await expect(import('@/lib/notifications/muapiHooks')).resolves.toBeTruthy()
  })

  it('the client itself still fails loudly, but only when it is used', async () => {
    const { supabase } = await import('@/lib/supabase')
    expect(typeof supabase).toBe('object')
    expect(() => supabase.from('x')).toThrow(/NEXT_PUBLIC_SUPABASE_URL/)
  })
})
