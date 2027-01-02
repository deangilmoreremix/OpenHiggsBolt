import { withAppBasePath } from '@/utils/appBasePath'
import { isEmbedded } from '@/config/embed'
import { TOKEN_KEY } from '@/config/embed'
/**
 * Sign-in through the main apps' Clerk. Enabled by the backend (GET /auth/clerk/config);
 * when off, every function here leaves the built-in sign-in as it was.
 */
import { useUserStore } from '@/stores/user'
import { request, resolveClientApiUrl } from '~/utils/api'
import { authLogout } from '~/utils/business/auth'
import { muapiKeySync } from '~/utils/business/muapiKey'
import type { ApiEnvelope, LoginData } from '~/types/business-api'
import { mapLoginDataToUser } from '~/utils/userProfile'

export interface ClerkInstanceConfig {
  publishableKey: string
  signInUrl: string
  upgradeUrl: string
  origins: string[]
}

export interface ClerkConfig {
  enabled: boolean
  instances: ClerkInstanceConfig[]
  sessionMaxMinutes: number
}

/** The part of window.Clerk used here (loaded from the instance's own domain). */
export interface ClerkJs {
  user?: { id: string } | null
  session?: { getToken: (options?: { skipCache?: boolean }) => Promise<string | null> } | null
  load: () => Promise<void>
  addListener: (listener: (resources: { user?: { id: string } | null }) => void) => () => void
  signOut: (options?: { redirectUrl?: string }) => Promise<void>
}

const SESSION_KEY = 'clerk-session'
const REDIRECT_KEY = 'clerk-redirect-at'

let active: { instance: ClerkInstanceConfig; maxAgeMs: number; clerk: ClerkJs | null } | null = null
let signingOut = false

export const isClerkMode = () => active !== null
export const isSigningOut = () => signingOut

export async function fetchClerkConfig(): Promise<ClerkConfig | null> {
  const res = await fetch(resolveClientApiUrl('/auth/clerk/config'), { cache: 'no-store' })
  // A backend without this feature has no such endpoint.
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Sign-in settings unavailable (${res.status})`)
  const body = (await res.json()) as { code?: number; data?: ClerkConfig }
  if (body.code === 404) return null
  if (body.code !== 200 || !body.data) throw new Error('Sign-in settings unavailable')
  return body.data
}

export function selectInstance(instances: ClerkInstanceConfig[], origin: string): ClerkInstanceConfig | undefined {
  return instances.find((i) => i.origins.includes(origin))
}

export function signInHref(signInUrl: string, returnTo: string): string {
  const url = new URL(signInUrl)
  url.searchParams.set('redirect_url', returnTo)
  return url.toString()
}

/** A publishable key is base64 of "<frontend api host>$". */
export function frontendApiHost(publishableKey: string): string {
  return atob(publishableKey.replace(/^pk_(test|live)_/, '')).replace(/\$$/, '')
}

export function setClerkInstance(instance: ClerkInstanceConfig, sessionMaxMinutes: number) {
  active = { instance, maxAgeMs: (sessionMaxMinutes * 60_000) / 2, clerk: null }
}

export async function loadClerk(publishableKey: string): Promise<ClerkJs> {
  const w = window as unknown as { Clerk?: ClerkJs }
  if (!w.Clerk) {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = `https://${frontendApiHost(publishableKey)}/npm/@clerk/clerk-js@5/dist/clerk.browser.js`
      script.async = true
      script.crossOrigin = 'anonymous'
      script.setAttribute('data-clerk-publishable-key', publishableKey)
      script.onload = () => resolve()
      script.onerror = () => {
        script.remove()
        reject(new Error('Could not load the sign-in service'))
      }
      document.head.appendChild(script)
    })
  }
  const clerk = w.Clerk
  if (!clerk) throw new Error('Could not load the sign-in service')
  await clerk.load()
  if (active) active.clerk = clerk
  return clerk
}

/**
 * Send the browser to the main app's sign-in, returning here afterwards.
 * Returns false (and stays) if we were just there, which means the session does not reach this address.
 */
export function goToSignIn(returnPath?: string | null): boolean {
  if (!active) return false
  if (Date.now() - Number(sessionStorage.getItem(REDIRECT_KEY) || 0) < 15_000) return false
  sessionStorage.setItem(REDIRECT_KEY, String(Date.now()))
  // Framed: the whole page signs in and comes back to the host's studio page, never to the frame.
  const page = isEmbedded() ? window.top! : window
  const returnTo = returnPath && !isEmbedded()
    ? new URL(withAppBasePath(returnPath), window.location.origin).toString()
    : page.location.href
  page.location.assign(signInHref(active.instance.signInUrl, returnTo))
  return true
}

/** True when the stored AID token belongs to this Clerk user and is not due for renewal. */
export function hasFreshSession(clerkUserId: string): boolean {
  if (!active || !localStorage.getItem(TOKEN_KEY)) return false
  try {
    const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || '{}') as { userId?: string; at?: number }
    return saved.userId === clerkUserId && Date.now() - Number(saved.at) < active.maxAgeMs
  } catch {
    return false
  }
}

let exchanging: Promise<void> | null = null

/** Trade the Clerk session token for an AID token. */
export function exchangeSession(): Promise<void> {
  exchanging ??= (async () => {
    const clerk = active?.clerk
    const clerkToken = await clerk?.session?.getToken({ skipCache: true })
    if (!clerk?.user || !clerkToken) throw new Error('No sign-in session')
    const clerkUserId = clerk.user.id
    const res = await request.post<ApiEnvelope<LoginData>>('/auth/clerk/login', {}, { headers: { 'X-Clerk-Token': clerkToken } })
    const data = (res as unknown as ApiEnvelope<LoginData>).data as LoginData
    if (clerk.user?.id !== clerkUserId || signingOut) return
    localStorage.setItem(SESSION_KEY, JSON.stringify({ userId: clerkUserId, at: Date.now() }))
    sessionStorage.removeItem(REDIRECT_KEY)
    useUserStore.getState().login(mapLoginDataToUser(data, ''), data.token)
  })().finally(() => {
    exchanging = null
  })
  return exchanging
}

/** Pick up a MuAPI key added, changed or removed on the main app. A failure changes nothing. */
export async function syncSiteKey(): Promise<void> {
  const clerkToken = await active?.clerk?.session?.getToken({ skipCache: true }).catch(() => null)
  if (clerkToken) await muapiKeySync(clerkToken).catch(() => {})
}

export function clearAidSession() {
  localStorage.removeItem(SESSION_KEY)
  useUserStore.getState().logout()
}

/** Delete the AID account, confirmed by a fresh Clerk token, then end the Clerk session. */
export async function deleteClerkAccount(): Promise<void> {
  if (isEmbedded()) throw new Error('Manage your account in the main app')
  const clerk = active?.clerk
  const clerkToken = await clerk?.session?.getToken({ skipCache: true })
  if (!active || !clerkToken) throw new Error('No sign-in session')
  signingOut = true
  try {
    await request.post<ApiEnvelope>('/auth/clerk/cancel', {}, { headers: { 'X-Clerk-Token': clerkToken } })
  } catch (error) {
    signingOut = false
    throw error
  }
  clearAidSession()
  await clerk?.signOut({ redirectUrl: active.instance.signInUrl })
}

/** A sign-out the user asked for. In Clerk mode it also ends the shared Clerk session. */
export function signOutUser() {
  if (!active) {
    useUserStore.getState().logout()
    return
  }
  // The Clerk session belongs to the host app: only renew the studio's own.
  if (isEmbedded()) {
    void authLogout().catch(() => {}).finally(clearAidSession)
    return
  }
  signingOut = true
  const { clerk, instance } = active
  void authLogout()
    .catch(() => {})
    .finally(async () => {
      clearAidSession()
      await clerk?.signOut({ redirectUrl: instance.signInUrl })
    })
}
