'use client'
import type { ReactNode } from 'react'
import { useDemoPersonalize } from '../DemoPersonalizeProvider'
import { usePersonalizableDemo } from './usePersonalizableDemo'

/** Wraps a demo video so it gets the left-edge personalize sidebar. Must render inside DemoPersonalizeProvider. */
export function PersonalizableFrame({ demo, className, children }: { demo: { slug: string; title?: string }; className?: string; children: ReactNode }) {
  const { openPersonalize } = useDemoPersonalize()
  const frameProps = usePersonalizableDemo(demo, openPersonalize)
  return (
    <div className={className} style={{ position: 'relative' }} {...frameProps}>
      {children}
    </div>
  )
}
