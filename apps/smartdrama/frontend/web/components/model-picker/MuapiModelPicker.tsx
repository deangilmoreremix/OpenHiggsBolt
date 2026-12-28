'use client'

// Feeds one SmartDrama model pool to the studios' own picker components and maps the choice back to a model code.
import catalog from './catalog.json'
import ImageModelDropdown from './ImageModelDropdown'
import VideoModelDropdown from './VideoModelDropdown'

export interface PickerOption {
  code: string
  name: string
  providerName?: string
}

interface Entry {
  id: string
  name: string
  searchText: string
  family: { id: string; provider: string; provider_name: string }
  variantsByMode: Record<string, { model: { id: string } }>
  defaultVariant: { model: { id: string } }
  codes: string[]
}

const kinds = catalog.kinds as Record<string, string>

/** Which studio picker a pool needs, or null when it holds no MuAPI model (keep the plain list). Text and music
 * models are not in the studio catalogue; they list in the image picker without its image-only tabs. */
export function muapiPickerKind(codes: string[]): 'image' | 'video' | null {
  const found = codes.map((code) => kinds[code]).find(Boolean)
  if (found === 'image' || found === 'video') return found
  return codes.some((code) => code.startsWith('muapi-')) ? 'image' : null
}

export function muapiPickerEntries(kind: 'image' | 'video', options: PickerOption[]) {
  const offered = new Map(options.map((option) => [option.code, option]))
  const covered = new Set<string>()
  const entries = (catalog[kind] as unknown as Entry[]).flatMap((entry) => {
    const codes = entry.codes.filter((code) => offered.has(code) && !covered.has(code))
    if (!codes.length) return []
    codes.forEach((code) => covered.add(code))
    const variantsByMode = Object.fromEntries(Object.entries(entry.variantsByMode).filter(([, v]) => offered.has(v.model.id)))
    // A single model keeps SmartDrama's name so that it matches the trigger.
    return [{ ...entry, codes, variantsByMode }]
  })
  // Models the studios do not put in their picker (and platform models in the same pool) stay selectable.
  for (const option of options) {
    if (covered.has(option.code)) continue
    const provider = option.code.startsWith('muapi-') ? 'muapi' : option.providerName || 'other'
    entries.push({
      id: option.code,
      name: option.name,
      searchText: `${option.name} ${option.code}`.toLowerCase(),
      family: { id: option.code, provider, provider_name: option.providerName || 'MuAPI' },
      variantsByMode: {},
      defaultVariant: { model: { id: option.code } },
      codes: [option.code],
    })
    covered.add(option.code)
  }
  return entries
}

export function MuapiModelPicker({ kind, options, value, onSelect, onClose, className = 'w-[min(480px,calc(100vw-2rem))]' }: {
  className?: string
  kind: 'image' | 'video'
  options: PickerOption[]
  value?: string
  onSelect: (code: string) => void
  onClose: () => void
}) {
  const entries = muapiPickerEntries(kind, options)
  const byCode = new Map(entries.flatMap((entry) => entry.codes.map((code) => [code, entry] as const)))
  const Dropdown = kind === 'video' ? VideoModelDropdown : ImageModelDropdown
  const choose = (entry: Entry, category: string) => {
    const code = entry.variantsByMode[category]?.model.id
      ?? (value && entry.codes.includes(value) ? value : undefined)
      ?? Object.values(entry.variantsByMode)[0]?.model.id
      ?? entry.codes[0]
    onSelect(code)
  }
  return (
    <div className={`muapi-model-picker ${className} rounded-xl border border-white/[0.08] bg-[#0c0c0f] p-3.5 text-white shadow-[0_10px_40px_rgba(0,0,0,0.8)]`}>
      <Dropdown selectedModel={value ?? ''} entries={entries} entryByVariantId={byCode} onSelect={choose} onClose={onClose} />
    </div>
  )
}
