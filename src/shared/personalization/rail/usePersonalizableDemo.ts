'use client'
import { useEffect } from 'react'
import { isComparisonDemo } from './eligibility'
import { usePersonalizeRails } from './usePersonalizeRails'
import type { AssetLibrary } from '../types'
import { assetsFromDetails, brandColorsFromDetails, clientFromDetails, registerPreviewApprove } from './handoff.js'

type OpenPersonalize = (opts: {
  source: unknown
  trigger?: HTMLElement | null
  access?: 'anonymous' | 'authenticated'
  initialGuidedStep?: 1 | 2 | 3 | 4
  initialClient?: Record<string, unknown>
  initialBrandColors?: { primary?: string }
  initialAssets?: AssetLibrary
  initialPreviewSettings?: unknown
}) => void

/**
 * One call makes a demo's video frame personalizable: starts the sidebar controller, registers the
 * "Preview and approve" hand-off (full modal on step 4), and returns the attributes to spread on the frame.
 * Comparison / before-after demos get the opt-out attribute instead.
 */
export function usePersonalizableDemo(
  demo: { slug: string; title?: string },
  openPersonalize: OpenPersonalize,
): Record<string, string> {
  const personalizable = !isComparisonDemo(demo)
  usePersonalizeRails(personalizable)
  useEffect(() => {
    if (!personalizable) return undefined
    return registerPreviewApprove(demo.slug, (state: Record<string, any>, trigger?: HTMLElement | null, studio?: { previewSettings?: unknown }) => {
      openPersonalize({ source: demo, trigger: trigger ?? null, access: 'anonymous', initialGuidedStep: 4, initialClient: clientFromDetails(state) as unknown as Record<string, unknown>, initialBrandColors: brandColorsFromDetails(state), initialAssets: assetsFromDetails(state) as AssetLibrary | undefined, ...(studio?.previewSettings ? { initialPreviewSettings: studio.previewSettings } : {}) })
      return true
    })
  }, [personalizable, demo, openPersonalize])
  return personalizable ? { 'data-pz-frame': '', 'data-pz-slug': demo.slug } : { 'data-no-personalize': '' }
}
