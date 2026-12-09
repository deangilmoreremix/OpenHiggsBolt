'use client'
/** Quick / Deep / Complete profile choice, shared by the Advanced Client section and Simple Mode step 1. */
import type { DiscoveryDepth } from './types'

const OPTIONS = [
  ['quick', 'Quick', 'Fast scan of the main pages'],
  ['deep', 'Deep', 'More pages: products, services, team and locations'],
  ['complete_profile', 'Complete profile', 'Deep scan plus brand, offers and business details'],
] as const

interface Props {
  value: DiscoveryDepth
  onChange: (v: DiscoveryDepth) => void
  disabled?: boolean
  colors: { cyan: string; muted: string; border: string }
}

export function DiscoveryDepthControl({ value, onChange, disabled, colors }: Props) {
  return (
    <div role="radiogroup" aria-label="Discovery depth" data-testid="discovery-depth" className="mt-2 flex flex-wrap" style={{ gap: 6 }}>
      {OPTIONS.map(([v, label, hint]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          title={hint}
          disabled={disabled}
          onClick={() => onChange(v)}
          className="rounded-[10px] text-[11px] font-bold disabled:opacity-50"
          style={{
            minHeight: 32,
            padding: '0 12px',
            border: `1px solid ${value === v ? colors.cyan : colors.border}`,
            background: value === v ? 'rgba(34,211,238,.12)' : 'transparent',
            color: value === v ? colors.cyan : colors.muted,
          }}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
