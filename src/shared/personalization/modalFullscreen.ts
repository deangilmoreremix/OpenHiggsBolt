/**
 * Lets a step ask the personalization modal to go full screen without prop-drilling. The modal listens;
 * a step calls requestFullscreenOnce() the first time a lot of content arrives. It asks once per browser
 * session, never again after the person leaves full screen themselves, and never on a small screen.
 */
import { useEffect } from 'react'

const KEY = 'smartvideo.pz.fullscreen'
type Listener = () => void
const listeners = new Set<Listener>()

const read = (): string | null => { try { return sessionStorage.getItem(KEY) } catch { return null } }
const write = (v: string): void => { try { sessionStorage.setItem(KEY, v) } catch { /* private mode */ } }

const isWideScreen = (): boolean => typeof window !== 'undefined' && window.innerWidth >= 900

/** Ask for full screen (once per session, wide screens only). Returns whether a request went out. */
export function requestFullscreenOnce(): boolean {
  if (!isWideScreen() || read() !== null) return false
  write('asked')
  listeners.forEach((l) => l())
  return true
}

/** Call when the person leaves full screen themselves: do not ask again this session. */
export function rememberFullscreenDeclined(): void { write('declined') }

export function useFullscreenRequest(onRequest: () => void): void {
  useEffect(() => {
    listeners.add(onRequest)
    return () => { listeners.delete(onRequest) }
  }, [onRequest])
}

/** Test helper. */
export function resetFullscreenAsk(): void { try { sessionStorage.removeItem(KEY) } catch { /* ignore */ } }
