/* eslint-disable @typescript-eslint/no-explicit-any */
'use client'
import { useMemo, useRef, useState } from 'react'
import { ScanSearch } from 'lucide-react'
import { measureAssets, groupNearDuplicates, rankAssetsForRole, suggestBrandColours } from '@/src/lib/landingPages/enhance/assetIntel.js'
import { rankLogoVariants } from '@/src/lib/landingPages/enhance/brand.js'
import { contrastRatio } from '@/src/lib/landingPages/templates.js'
import { ui } from './ui'

const MAX_CHECKED = 40
const isLogo = (a: any) => !!a.isSiteLogo || a.category === 'logo'

export type AssetNotes = { size?: string; shape?: string; transparent?: boolean; duplicateOf?: string; bestLogo?: 'light' | 'dark' | 'both'; warnings: string[]; unreadable?: boolean }

/**
 * Looks at the pictures of a business profile in this browser (size, see-through background, brightness, colours, "is this the same picture
 * as another"). Nothing is uploaded and nothing is stored with the profile; the results only describe what is on screen. A picture on a site
 * that does not allow other sites to read it is reported as unreadable, never guessed.
 */
export function useAssetAnalysis(profile: any, { only }: { only?: (a: any) => boolean } = {}) {
  const [results, setResults] = useState<Record<string, any> | null>(null)
  const [busy, setBusy] = useState(false)
  const run = useRef(0)
  const start = async () => {
    const assets = (profile?.assets || []).filter((a: any) => a.type === 'image' && !a.rejected && !a.broken && (!only || only(a))).slice(0, MAX_CHECKED)
    const mine = ++run.current
    setBusy(true)
    try { const r = await measureAssets(assets); if (mine === run.current) setResults(r) } finally { if (mine === run.current) setBusy(false) }
  }
  const derived = useMemo(() => {
    if (!results) return null
    const assets: any[] = (profile?.assets || []).filter((a: any) => results[a.id])
    const measured: Record<string, any> = {}
    assets.forEach((a) => { if (results[a.id]?.ok) measured[a.id] = results[a.id] })
    const ranked = rankAssetsForRole(assets.filter((a) => !isLogo(a)), 'gallery', { profile, measured })
    const notes: Record<string, AssetNotes> = {}
    assets.forEach((a) => {
      const r = results[a.id]
      notes[a.id] = r?.ok
        ? { size: `${r.width}×${r.height}`, shape: r.aspectLabel, transparent: r.hasTransparency, warnings: [] }
        : { warnings: [], unreadable: true }
    })
    ranked.forEach((r: any) => { if (notes[r.id] && !notes[r.id].unreadable) { notes[r.id].warnings = r.warnings; if (r.duplicateOf) notes[r.id].duplicateOf = r.duplicateOf } })
    const logos = assets.filter((a) => isLogo(a) && measured[a.id]).map((a) => ({ id: a.id, url: a.url, hasTransparency: measured[a.id].hasTransparency, meanLuminance: measured[a.id].meanLuminance, width: measured[a.id].width }))
    if (logos.length) {
      const light = rankLogoVariants(logos, 'light')[0]; const dark = rankLogoVariants(logos, 'dark')[0]
      if (light && dark && light.id === dark.id) notes[light.id].bestLogo = 'both'
      else { if (light) notes[light.id].bestLogo = 'light'; if (dark) notes[dark.id].bestLogo = 'dark' }
    }
    const colours = suggestBrandColours(assets.filter((a) => measured[a.id]).map((a) => ({ id: a.id, role: isLogo(a) ? 'logo' : 'picture', palette: measured[a.id].palette })))
    const dupes = groupNearDuplicates(assets.filter((a) => measured[a.id]).map((a) => ({ id: a.id, hash: measured[a.id].hash })))
    const unreadable = assets.filter((a) => !results[a.id]?.ok).length
    return { notes, colours, dupes, unreadable, checked: assets.length }
  }, [results, profile])
  return { start, busy, done: !!results, ...(derived || { notes: {} as Record<string, AssetNotes>, colours: [] as any[], dupes: [] as string[][], unreadable: 0, checked: 0 }) }
}

/** The one "Check pictures" button and what it found overall. */
export function AssetCheckBar({ analysis, label = 'Check pictures' }: { analysis: ReturnType<typeof useAssetAnalysis>; label?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2 mb-3" data-asset-check>
      <button type="button" className={ui.ghost} disabled={analysis.busy} onClick={() => void analysis.start()}><ScanSearch size={12} aria-hidden /> {analysis.busy ? 'Checking…' : label}</button>
      {analysis.done && !analysis.busy ? (
        <span role="status" className="text-[11px] text-white/60" data-testid="asset-check-summary">
          {analysis.checked} checked
          {analysis.dupes.length ? `, ${analysis.dupes.length} set${analysis.dupes.length === 1 ? '' : 's'} that look the same` : ''}
          {analysis.unreadable ? `, ${analysis.unreadable} could not be read (their website does not allow it; nothing was guessed)` : ''}.
        </span>
      ) : <span className="text-[11px] text-white/40">Looks at size, shape, see-through backgrounds and colours in this browser. Nothing is uploaded.</span>}
    </div>
  )
}

/** Colours found in the logo and pictures, as swatches the owner can add to the brand colours. Contrast on a white page is shown; the accent is still checked when applied. */
export function ColourSuggestions({ analysis, profile, onChange }: { analysis: ReturnType<typeof useAssetAnalysis>; profile: any; onChange: (next: any) => void }) {
  const have: string[] = (profile?.brand?.colors || []).map((c: string) => String(c).toLowerCase())
  const fresh = analysis.colours.filter((c: any) => !have.includes(c.hex))
  if (!analysis.done || !fresh.length) return null
  const add = (hex: string) => onChange({ ...profile, brand: { ...(profile.brand || {}), colors: [...have, hex].slice(0, 8) } })
  return (
    <div className="grid gap-1" data-colour-suggestions>
      <div className="text-[11px] text-white/50">Colours found in the logo and pictures (suggestions; pick the ones that are really yours)</div>
      <ul className="flex flex-wrap gap-2">
        {fresh.map((c: any) => (
          <li key={c.hex}>
            <button type="button" className={`${ui.ghost} gap-1`} aria-label={`Add colour ${c.hex} from the ${c.source}`} onClick={() => add(c.hex)}>
              <span aria-hidden className="h-3 w-3 rounded-full border border-white/20" style={{ background: c.hex }} />{c.hex}
              <span className="text-[10px] text-white/40">{contrastRatio(c.hex, '#ffffff').toFixed(1)}:1 on white</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
