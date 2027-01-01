'use client'

import { askHostForApiKeys, isEmbedded, retryColdStart } from '@/config/embed'
import { muapiKeyStatus } from '@/utils/business/muapiKey'
import { useEffect, useState } from 'react'
import { useUserStore } from '@/stores/user'
import {
  clearAidSession,
  exchangeSession,
  fetchClerkConfig,
  goToSignIn,
  hasFreshSession,
  isSigningOut,
  loadClerk,
  selectInstance,
  signOutUser,
  setClerkInstance,
  syncSiteKey,
  type ClerkInstanceConfig
} from '~/utils/clerkAuth'

type State =
  | { kind: 'loading'; waking?: boolean }
  | { kind: 'ready' }
  | { kind: 'signed-out' }
  | { kind: 'error'; message: string; upgradeUrl?: string; canSignOut?: boolean }

/** Worded here by status code: the server's error filter may replace its own messages. */
const MESSAGES: Record<number, string> = {
  401: 'Your sign-in could not be verified.',
  403: 'Your account does not include access to this app.',
  423: 'This account is disabled.',
  503: 'Could not check your purchase just now. Try again in a moment.'
}

const NOT_CONFIGURED = 'Sign-in is not set up for this address. Please contact the site administrator.'

const message = (error: unknown) =>
  MESSAGES[(error as { code?: number })?.code ?? 0] ?? (error instanceof Error && error.message ? error.message : 'Sign-in failed')

/**
 * Nothing renders until the visitor has an AID session from Clerk; signed-out visitors are sent to the main
 * app's sign-in page. If Clerk is not configured it stays closed: there is no other way to sign in.
 */
export function ClerkGate({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>({ kind: 'loading' })

  useEffect(() => {
    let stopped = false
    const cleanups: Array<() => void> = []
    const show = (next: State) => { if (!stopped) setState(next) }
    const toSignIn = () => show(goToSignIn() ? { kind: 'loading' } : { kind: 'signed-out' })

    async function start() {
      const config = await retryColdStart(fetchClerkConfig, () => show({ kind: 'loading', waking: true }))
      if (!config?.enabled) return show({ kind: 'error', message: NOT_CONFIGURED })
      const instance: ClerkInstanceConfig | undefined = selectInstance(config.instances, window.location.origin)
      if (!instance) return show({ kind: 'error', message: NOT_CONFIGURED })
      setClerkInstance(instance, config.sessionMaxMinutes)
      useUserStore.getState().hydrateFromStorage()
      const clerk = await loadClerk(instance.publishableKey)
      if (stopped) return
      if (!clerk.user) {
        clearAidSession()
        return toSignIn()
      }
      let userId = clerk.user.id

      const renew = async (force: boolean) => {
        if (stopped || isSigningOut() || (!force && hasFreshSession(userId))) return
        try {
          await exchangeSession()
          show({ kind: 'ready' })
        } catch (error) {
          const code = (error as { code?: number })?.code
          if (code === 403) {
            clearAidSession()
            show({ kind: 'error', message: message(error), upgradeUrl: instance.upgradeUrl, canSignOut: true })
          } else if (!useUserStore.getState().token) {
            show({ kind: 'error', message: message(error), canSignOut: true })
          }
        }
      }

      if (hasFreshSession(userId)) {
        // Signing in reads the key on the server; a kept session asks for it here.
        await syncSiteKey()
        show({ kind: 'ready' })
      } else {
        clearAidSession()
        await renew(true)
      }
      if (stopped) return

      cleanups.push(clerk.addListener(({ user }) => {
        if (user === undefined || isSigningOut()) return
        if (user === null) {
          clearAidSession()
          toSignIn()
        } else if (user.id !== userId) {
          userId = user.id
          clearAidSession()
          void renew(true)
        }
      }))
      const check = () => { void renew(false) }
      const timer = window.setInterval(check, 60_000)
      document.addEventListener('visibilitychange', check)
      // Coming back from the main app: its API key may have changed.
      const resync = () => { if (document.visibilityState === 'visible' && !isSigningOut()) void syncSiteKey() }
      document.addEventListener('visibilitychange', resync)
      // The host app's API keys window is on the same page, so coming back from it only moves focus.
      window.addEventListener('focus', resync)
      cleanups.push(() => document.removeEventListener('visibilitychange', resync), () => window.removeEventListener('focus', resync))
      if (isEmbedded()) void muapiKeyStatus().then((key) => { if (!stopped && !key.configured) askHostForApiKeys() }).catch(() => {})
      // An expired AID session (401) clears the token; get a new one, at most every 30s.
      let last = 0
      cleanups.push(useUserStore.subscribe((now, before) => {
        if (now.token || !before.token || Date.now() - last < 30_000) return
        last = Date.now()
        window.setTimeout(check, 0)
      }))
      cleanups.push(() => window.clearInterval(timer), () => document.removeEventListener('visibilitychange', check))
    }

    start().catch((error) => show({ kind: 'error', message: message(error) }))
    return () => {
      stopped = true
      cleanups.forEach((cleanup) => cleanup())
    }
  }, [])

  if (state.kind === 'ready') return <>{children}</>
  return (
    <div role="status" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24, textAlign: 'center' }}>
      {state.kind === 'loading' && <p>{state.waking ? 'Starting the studio. This can take a few minutes…' : 'Signing you in…'}</p>}
      {state.kind === 'signed-out' && (
        <>
          <p>Your sign-in did not reach this app.</p>
          <button type="button" onClick={() => { sessionStorage.removeItem('clerk-redirect-at'); goToSignIn() }}>Sign in</button>
        </>
      )}
      {state.kind === 'error' && (
        <>
          <p>{state.message}</p>
          {state.upgradeUrl ? <a href={state.upgradeUrl} target="_top">Get access</a> : null}
          <button type="button" onClick={() => window.location.reload()}>Try again</button>
          {state.canSignOut && !isEmbedded() ? <button type="button" onClick={signOutUser}>Sign out</button> : null}
        </>
      )}
    </div>
  )
}
