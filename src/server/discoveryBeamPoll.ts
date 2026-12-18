/**
 * Maps the Scrapling Beam worker's snake_case result onto the contract the
 * personalization modal already reads (`result.discoveredAssets`), and syncs a
 * Beam-backed job row. Shared by the base route GET and the /status route so
 * the client's existing polling works for deep discovery.
 */
import type { DiscoveredAsset, DiscoveredAssetCategory } from '@/shared/personalization/types'
import type { BeamDiscoveryResponse, BeamJobUsage } from '@/server/discoveryBeamClient'

const CATEGORIES: ReadonlySet<string> = new Set<DiscoveredAssetCategory>([
  'person', 'logo', 'product', 'service', 'completed_work', 'storefront',
  'office', 'branded_vehicle', 'team', 'brand', 'irrelevant',
])

type BeamAsset = BeamDiscoveryResponse['discovered_assets'][number]

export function normalizeBeamAsset(a: BeamAsset): DiscoveredAsset | null {
  if (!a || typeof a.preview_url !== 'string' || !/^https?:\/\//i.test(a.preview_url)) return null
  const category = CATEGORIES.has(a.category) ? (a.category as DiscoveredAssetCategory) : 'irrelevant'
  return {
    id: a.id,
    sourceUrl: a.source_url || a.preview_url,
    previewUrl: a.preview_url,
    sourceType: 'WEBSITE',
    category,
    confidence: a.confidence,
    qualityScore: a.quality_score,
    relevanceScore: a.relevance_score,
    selected: false,
    recommended: false,
    rejected: category === 'irrelevant',
    assignedSection: null,
    autoAssigned: false,
    sourcePage: a.source_page,
    altText: a.alt_text,
    extractionMethod: a.extraction_method,
    extractedAt: a.extracted_at,
    relatedName: a.related_name,
    relatedKind: a.related_kind === 'product' || a.related_kind === 'service' || a.related_kind === 'team' ? a.related_kind : undefined,
    ...(typeof a.subtype === 'string' && a.subtype ? { subtype: a.subtype.slice(0, 40) } : {}),
    ...(Number.isFinite(a.width) && Number.isFinite(a.height) && (a.width as number) > 0 && (a.height as number) > 0 ? { width: a.width as number, height: a.height as number } : {}),
    ...(Number.isFinite(a.aspect_ratio) ? { aspectRatio: a.aspect_ratio as number } : {}),
    ...(a.orientation === 'landscape' || a.orientation === 'portrait' || a.orientation === 'square' ? { orientation: a.orientation } : {}),
    ...(a.transparency_hint === 'likely' || a.transparency_hint === 'possible' || a.transparency_hint === 'unlikely' ? { transparencyHint: a.transparency_hint } : {}),
    ...(typeof a.reason === 'string' && a.reason ? { reason: a.reason.slice(0, 240) } : {}),
  }
}

const count = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : undefined)

/**
 * The worker's per-job metering (Phase 26) in the app's camelCase. `undefined` when the deployed worker predates it, so a
 * missing key never turns into a fake zero. Metering only: nothing here prices anything.
 */
export function normalizeBeamUsage(u: BeamJobUsage | null | undefined): { pagesCrawled?: number; bytesFetched?: number; durationMs?: number; pagesBlocked?: number } | undefined {
  if (!u || typeof u !== 'object') return undefined
  const out = { pagesCrawled: count(u.pages_crawled), bytesFetched: count(u.bytes_fetched), durationMs: count(u.duration_ms), pagesBlocked: count(u.pages_blocked) }
  return Object.values(out).some((v) => v !== undefined) ? out : undefined
}

export function normalizeBeamResult(result: BeamDiscoveryResponse | undefined | null): Record<string, unknown> | null {
  if (!result) return null
  const assets = (Array.isArray(result.discovered_assets) ? result.discovered_assets : [])
    .map(normalizeBeamAsset)
    .filter((x): x is DiscoveredAsset => x !== null)
  return {
    ok: !result.error,
    providerUsed: 'scrapling_beam',
    depth: result.depth,
    pagesCrawled: result.pages_crawled,
    rawCandidates: result.raw_candidates,
    cacheHit: result.cache_hit,
    duration: result.duration_ms,
    // Passed through whole: Phase 26 adds faqs (with method/confidence), ratings, events, team_members, headlines and
    // industry_hints to it, each row with source_url/method/confidence. workerProfile.js maps them.
    businessProfile: result.business_profile ?? null,
    usage: normalizeBeamUsage(result.usage),
    blockedReason: typeof result.blocked_reason === 'string' && result.blocked_reason ? result.blocked_reason : undefined,
    discoveredAssets: assets,
    count: assets.length,
  }
}
