'use client'

import { usePuck } from '@puckeditor/core'

/**
 * Puck's selection can only be changed from inside the <Puck> tree. This renders nothing visible: it is mounted through
 * the `headerActions` override and hands the quality checker's "Go to section" a function that selects a block by id
 * (and scrolls it into view in the editor frame).
 */
export type SelectBlock = (componentId: string) => boolean

export function PuckSelectBridge({ selectRef }: { selectRef: { current: SelectBlock | null } }) {
  const { getSelectorForId, dispatch } = usePuck()
  selectRef.current = (id: string) => {
    // 'root' is the page settings (colours, fonts): Puck shows them when no block is selected.
    if (id === 'root') { dispatch({ type: 'setUi', ui: { itemSelector: null } } as any); return true }
    const selector = getSelectorForId(id)
    if (!selector) return false
    dispatch({ type: 'setUi', ui: { itemSelector: selector } } as any)
    const frame = document.querySelector<HTMLIFrameElement>('iframe#preview-frame') || document.querySelector<HTMLIFrameElement>('.hb-puck iframe')
    const target = frame?.contentDocument?.querySelector(`[data-puck-component="${CSS.escape(id)}"]`)
    setTimeout(() => (target as HTMLElement | null)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }), 50)
    return true
  }
  return null
}
