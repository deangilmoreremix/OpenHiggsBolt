// Pure UI helpers shared by the Brand Studio pages (kept out of the components so they are unit-testable).
import { STUDIO_PLATFORMS, isRecommendedPlatform } from './platforms'
import { SOURCE_PROMPTS } from './animate'
import type { Block, BlockKey } from './layout'

/** Example shown in empty colour inputs. */
export const HEX_PLACEHOLDER = '#3366ff'

/** `#rrggbb`, `rrggbb` and `#rgb` -> lowercase `#rrggbb`; anything else -> null (silently ignored by the editors). */
export function normalizeHex(raw: string): string | null {
  const v = String(raw || '').trim().toLowerCase()
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/.exec(v)
  if (!m) return null
  const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1]
  return `#${h}`
}

/** Chip editors: trimmed, empty and duplicate values are ignored. */
export function addUnique(list: string[], raw: string): string[] {
  const v = raw.trim()
  return !v || list.includes(v) ? list : [...list, v]
}

/** Key messages: trimmed and empty ignored, but duplicates ARE allowed. */
export function addLine(list: string[], raw: string): string[] {
  const v = raw.trim()
  return v ? [...list, v] : list
}

/** Palette editor: normalised hex, invalid or duplicate colours ignored. */
export function addColor(list: string[], raw: string): string[] {
  const hex = normalizeHex(raw)
  return !hex || list.includes(hex) ? list : [...list, hex]
}

/** Recommended platforms are pre-ticked; when none of them match, all 8 are. */
export function defaultPlatformSelection(recommended: string[] | undefined): string[] {
  const hit = STUDIO_PLATFORMS.filter((p) => isRecommendedPlatform(p, recommended)).map((p) => p.id)
  return hit.length ? hit : STUDIO_PLATFORMS.map((p) => p.id)
}

/** Worker pool: runs `worker` over `items` with at most `limit` in flight. A worker that throws does not stop the others. */
export async function runPool<T>(items: T[], limit: number, worker: (item: T, index: number) => Promise<void>): Promise<void> {
  let cursor = 0
  const lane = async () => {
    while (cursor < items.length) {
      const i = cursor++
      try { await worker(items[i], i) } catch { /* the worker reports its own errors */ }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane))
}

export const CAMPAIGN_CONCURRENCY = 3
export const PHOTO_CONCURRENCY = 2

/** Assets grouped under the concept they were generated for (missing/invalid concept_index -> 0). */
export function groupAssetsByConcept<T extends { concept_index?: unknown }>(assets: T[]): Record<number, T[]> {
  const out: Record<number, T[]> = {}
  for (const a of assets) {
    const n = Number(a.concept_index)
    const k = Number.isInteger(n) && n >= 0 ? n : 0
    ;(out[k] ||= []).push(a)
  }
  return out
}

export const truncate = (s: unknown, n: number) => String(s ?? '').slice(0, n)

// ── Asset editor ────────────────────────────────────────────────────────────
/** Font size per block size: scales with the canvas width (container query units) inside sane pixel bounds. */
export const SIZE_FONT = {
  small: 'clamp(10px, 1.4cqw, 18px)',
  medium: 'clamp(14px, 2.2cqw, 26px)',
  large: 'clamp(20px, 3.4cqw, 44px)',
  huge: 'clamp(28px, 5.5cqw, 80px)',
} as const

export const SYSTEM_FONTS = [
  { label: 'System Sans', value: 'ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif' },
  { label: 'System Serif', value: "ui-serif, Georgia, Cambria, 'Times New Roman', serif" },
  { label: 'System Mono', value: 'ui-monospace, SFMono-Regular, Menlo, Monaco, monospace' },
  { label: 'Inter', value: 'Inter, system-ui, sans-serif' },
  { label: 'Helvetica', value: 'Helvetica, Arial, sans-serif' },
  { label: 'Georgia', value: 'Georgia, serif' },
] as const

export function brandFontOptions(brandFonts: string[] | undefined) {
  return (brandFonts || [])
    .map((f) => String(f).trim())
    .filter((f) => f && !f.startsWith('-') && f.toLowerCase() !== 'system-ui')
    .map((f) => ({ value: `${f}, system-ui, sans-serif`, label: `${f} (brand)` }))
}

/** Brand fonts first, then the system list; the current value is added when it matches none (so the select never shows blank). */
export function fontOptions(brandFonts: string[] | undefined, current?: string) {
  const opts: { value: string; label: string }[] = [...brandFontOptions(brandFonts), ...SYSTEM_FONTS]
  if (current && !opts.some((o) => o.value === current)) opts.push({ value: current, label: current })
  return opts
}

export const DEFAULT_FONT_STACK = 'ui-sans-serif, system-ui, sans-serif'
export const defaultFontFamily = (brandFonts: string[] | undefined) => brandFontOptions(brandFonts)[0]?.value ?? DEFAULT_FONT_STACK

/** Colour swatches: white, black, then the brand palette (the background picker also offers "none" first). */
export function paletteSwatches(primary: string[] = [], secondary: string[] = [], withNone = false): string[] {
  const out = [...(withNone ? [''] : []), '#ffffff', '#000000', ...primary, ...secondary]
  return out.filter((c, i) => out.indexOf(c) === i)
}

/** Inline style for a text block on the canvas. Blocks without a background keep a soft shadow for readability. */
export function blockStyle(key: BlockKey, b: Block, active: boolean): Record<string, string | number | undefined> {
  const cta = key === 'cta'
  return {
    fontSize: SIZE_FONT[b.size], color: b.color, fontFamily: b.fontFamily, textAlign: b.align,
    fontWeight: key === 'headline' ? 700 : cta ? 600 : 400, lineHeight: 1.15, maxWidth: '90%',
    background: b.bg || undefined,
    padding: cta ? '0.5em 1em' : b.bg ? '0.25em 0.5em' : 0,
    borderRadius: cta ? '9999px' : b.bg ? '0.25em' : 0,
    textShadow: b.bg ? undefined : '0 0.1em 0.6em rgba(0,0,0,0.65)',
    outline: active ? '2px dashed rgba(255,255,255,0.6)' : 'none', outlineOffset: 4, cursor: 'pointer',
  }
}

// ── Photo Studio ────────────────────────────────────────────────────────────
export const photoKey = (categoryId: string, styleId: string) => `${categoryId}/${styleId}`

export function photoGenerateLabel(hasProduct: boolean, selected: number, running: boolean): string {
  if (running) return 'Generating…'
  if (!hasProduct) return 'Upload a product first'
  return `Generate ${selected} shot${selected === 1 ? '' : 's'}`
}

// ── Animate ─────────────────────────────────────────────────────────────────
export type AnimateSource = 'asset' | 'photoshoot' | 'upload'
export const ANIMATE_DEFAULTS: Record<AnimateSource, string> = { asset: SOURCE_PROMPTS.asset, photoshoot: SOURCE_PROMPTS.photoshoot, upload: SOURCE_PROMPTS.image }

export function parseAnimateQuery(search: string) {
  const q = new URLSearchParams(search)
  const st = q.get('sourceType')
  const sourceType: AnimateSource = st === 'asset' || st === 'photoshoot' ? st : 'upload'
  return { image: q.get('image') || '', sourceType, sourceId: q.get('sourceId') || '', brandId: q.get('brandId') || '' }
}

export const animateHref = (image: string, sourceType: AnimateSource, sourceId: string) =>
  `/animate?image=${encodeURIComponent(image)}&sourceType=${sourceType}&sourceId=${encodeURIComponent(sourceId)}`
