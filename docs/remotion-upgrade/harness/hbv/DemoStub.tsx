/** Stub of DemoPersonalizeProvider for the harness: a settings store behind the same hook names the OverlayEditor reads. */
import React from 'react'
type S = { previewSettings: any }
const store: { s: any; listeners: Set<() => void> } = { s: null, listeners: new Set() }
export const __setSettings = (s: any) => { store.s = s; store.listeners.forEach((f) => f()) }
export const __getSettings = () => store.s
const noop = () => {}
function useStoreSettings() {
  const [, force] = React.useReducer((x: number) => x + 1, 0)
  React.useEffect(() => { store.listeners.add(force); return () => { store.listeners.delete(force) } }, [])
  return store.s
}
export function useDemoPersonalize(): any {
  const previewSettings = useStoreSettings()
  const base: Record<string, any> = {
    previewSettings,
    assets: {},
    updatePreviewLayer: (id: string, patch: any) => __setSettings({ ...store.s, layers: store.s.layers.map((l: any) => (l.id === id ? { ...l, ...patch } : l)) }),
    updatePreviewComposition: (patch: any) => __setSettings({ ...store.s, ...patch }),
    canUndoPreview: false, canRedoPreview: false,
  }
  return new Proxy(base, { get: (t, k: string) => (k in t ? t[k] : noop) })
}
export const DemoPersonalizeProvider = ({ children }: { children: React.ReactNode }) => <>{children}</>
