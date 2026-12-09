import { useEffect, useState } from 'react'
import { cancelBackgroundRemovalPrefetch, prefetchBackgroundRemovalModel } from './backgroundRemovalClient'

/**
 * Warms the background-removal model up (a ~192 MB one-time download) once the visitor has started
 * finding their brand's images in an open modal, so the first real cutout does not wait for it.
 *
 * Opening the modal alone never starts the download: /demo opens it on page load for every visitor.
 * Nothing starts without consent, with auto mode off, or where removal is unsupported
 * (`willAutoCutOut` is false then). Closing the modal stops an unfinished warm-up and resets the gate.
 */
export function useCutoutWarmup(isOpen: boolean, discoveryStarted: boolean, willAutoCutOut: boolean): void {
  const [wanted, setWanted] = useState(false)

  useEffect(() => {
    // One arm per open window: once the visitor has started finding images the warm-up keeps going,
    // even if that search settles or is stopped; closing the window cancels it and re-arms the gate.
    if (!isOpen) setWanted(false)
    else if (discoveryStarted) setWanted(true)
  }, [isOpen, discoveryStarted])

  useEffect(() => {
    if (!isOpen || !wanted || !willAutoCutOut) return undefined
    void prefetchBackgroundRemovalModel()
    return () => cancelBackgroundRemovalPrefetch()
  }, [isOpen, wanted, willAutoCutOut])
}
