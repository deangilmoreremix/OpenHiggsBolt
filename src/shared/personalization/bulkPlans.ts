/**
 * One plan per business, from one approved source video. For each business that was read in a bulk run, the
 * same plan engine the single-business panel uses proposes a headline, call to action, offer and contact line
 * from that business's own saved profile and nothing else, so a profile never borrows another business's facts.
 *
 * Preparation only: nothing is applied, no video is rendered, no paid generation starts. Photos are chosen later,
 * per business, when that business is opened (the bulk run keeps profiles, not images).
 */
import type { BeamBusinessProfile } from './beamProfileContent'
import { bulkReadiness, type BulkReadiness } from './bulkDiscovery'
import { buildPlan, catalogChoices, type PlanItem } from './personalizationPlan'
import type { VideoRole } from './roleSuggestions'

export interface BusinessPlanSummary {
  name: string
  website: string
  readiness: BulkReadiness
  headline?: string
  support?: string
  cta?: string
  offer?: string
  phone?: string
  product?: string
  service?: string
  /** Products whose own page or listing gave a photo (the photo itself is picked when the business is opened). */
  productsWithPhoto: number
  sources: string[]
}

const text = (items: readonly PlanItem[], id: string): PlanItem | undefined => items.find((i) => i.id === id && i.proposed)

export function summarizeBusinessPlan(
  target: { name: string; website: string },
  profile: BeamBusinessProfile | null | undefined,
  roles: readonly VideoRole[],
  now: Date = new Date(),
): BusinessPlanSummary {
  const { products, services } = catalogChoices(profile)
  const product = products[0]?.name
  const service = !product ? services[0]?.name : undefined
  const items = buildPlan({
    assets: [], profile, client: { businessName: target.name }, roles,
    slots: { product: Math.max(1, Math.min(3, products.length)), service: 1 }, placed: {}, showEndCard: false,
    selection: { products: product ? [product] : [], services: service ? [service] : [] }, now,
  })
  const pick = (id: string) => text(items, id)
  const used = [pick('text.headline'), pick('text.support'), pick('cta.text'), pick('text.offer'), pick('cta.phone')].filter(Boolean) as PlanItem[]
  return {
    name: target.name, website: target.website, readiness: bulkReadiness(profile),
    headline: pick('text.headline')?.proposed, support: pick('text.support')?.proposed,
    cta: pick('cta.text')?.proposed, offer: pick('text.offer')?.proposed, phone: pick('cta.phone')?.proposed,
    product, service, productsWithPhoto: products.filter((p) => p.image_url).length,
    sources: [...new Set(used.map((i) => i.sourceUrl).filter(Boolean) as string[])],
  }
}

const cell = (v: unknown): string => {
  const s = String(v ?? '')
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function plansToCsv(plans: readonly BusinessPlanSummary[]): string {
  const head = ['business', 'website', 'details_found', 'headline', 'supporting_line', 'call_to_action', 'offer', 'phone', 'product', 'service', 'products_with_photo', 'sources']
  const rows = plans.map((p) => [p.name, p.website, `${p.readiness.found}/${p.readiness.of}`, p.headline, p.support, p.cta, p.offer, p.phone, p.product, p.service, p.productsWithPhoto, p.sources.join(' ')].map(cell).join(','))
  return [head.join(','), ...rows].join('\r\n') + '\r\n'
}
