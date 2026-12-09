'use client'
/** Quick / Deep / Complete profile choice, shared by the Advanced Client section and Simple Mode step 1. */
import type { DiscoveryDepth } from './types'

const OPTIONS = [
  ['quick', 'Quick', 'Fast scan of the main pages'],
  ['deep', 'Deep', 'More pages: products, services, team and locations'],
  ['complete_profile', 'Complete profile', 'Deep scan plus brand, offers and business details'],
] as const

/** Upper page limits, mirroring the worker (default 8 pages, x3 deep, x5 complete). Limits, not measured counts. */
export const DEPTH_PAGE_LIMIT: Record<DiscoveryDepth, number | null> = { quick: null, deep: 24, complete_profile: 40 }

export function depthScopeHint(depth: DiscoveryDepth): string {
  const n = DEPTH_PAGE_LIMIT[depth]
  return n === null
    ? 'Scans the main pages with the standard engine.'
    : `Reads up to ${n} pages of this website, fewer if it has fewer. No AI credits are used for discovery.`
}

/** Asset categories the worker can filter on. Empty selection = all. */
export const DISCOVERY_CATEGORIES = [
  ['logo', 'Logos'], ['product', 'Products'], ['service', 'Services'], ['team', 'People & team'],
  ['storefront', 'Storefront'], ['office', 'Interiors'], ['brand', 'Brand'], ['completed_work', 'Completed work'],
] as const

interface Props {
  /** Optional category filter (Advanced only); shown for deep / complete depth. */
  categories?: string[]
  onCategoriesChange?: (c: string[]) => void
  value: DiscoveryDepth
  onChange: (v: DiscoveryDepth) => void
  disabled?: boolean
  colors: { cyan: string; muted: string; border: string }
}

export function DiscoveryDepthControl({ value, onChange, disabled, colors, categories, onCategoriesChange }: Props) {
  return (
    <>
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
    <p data-testid="discovery-scope-hint" className="mt-1 text-[11px]" style={{ color: colors.muted }}>{depthScopeHint(value)}</p>
    {onCategoriesChange && value !== 'quick' && (
      <div role="group" aria-label="Asset categories" data-testid="discovery-categories" className="mt-2 flex flex-wrap" style={{ gap: 6 }}>
        {DISCOVERY_CATEGORIES.map(([id, label]) => {
          const on = (categories ?? []).includes(id)
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              disabled={disabled}
              onClick={() => onCategoriesChange(on ? (categories ?? []).filter((c) => c !== id) : [...(categories ?? []), id])}
              className="rounded-[10px] text-[11px] font-bold disabled:opacity-50"
              style={{ minHeight: 28, padding: '0 10px', border: `1px solid ${on ? colors.cyan : colors.border}`, background: on ? 'rgba(34,211,238,.12)' : 'transparent', color: on ? colors.cyan : colors.muted }}
            >
              {label}
            </button>
          )
        })}
        <span className="text-[11px]" style={{ color: colors.muted, alignSelf: 'center' }}>{(categories ?? []).length ? 'Only the selected asset types' : 'All asset types'}</span>
      </div>
    )}
    </>
  )
}
