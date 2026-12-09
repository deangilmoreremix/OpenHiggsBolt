/**
 * Maps the Scrapling worker's reusable business profile onto the client-form
 * fields the finder may auto-fill. Extracted facts only: nothing is invented,
 * and offers / CTAs are deliberately NOT auto-filled — they stay reviewable
 * suggestions until the user approves them (validity and ownership unknown).
 * The result goes through `mergeAutoFilledContent`, so typed values win.
 */
import type { AutoFilledValues } from './businessContentFromResearch'

type Maybe<T> = T | null | undefined
interface Sourced { value?: Maybe<string> }
interface NamedItem { name?: Maybe<string> }

export interface BeamBusinessProfile {
  name?: Maybe<string>
  category?: Maybe<string>
  address?: Maybe<string>
  phone?: Maybe<Sourced>
  email?: Maybe<Sourced>
  social_profiles?: Maybe<Record<string, string>>
  products?: Maybe<NamedItem[]>
  services?: Maybe<NamedItem[]>
  brand?: Maybe<{ messaging?: Maybe<string> }>
}

const clean = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const isHttp = (v: string): boolean => /^https?:\/\//i.test(v)

export function businessContentFromBeamProfile(profile: Maybe<BeamBusinessProfile>): AutoFilledValues {
  const out: AutoFilledValues = {}
  if (!profile || typeof profile !== 'object') return out
  const set = (key: keyof AutoFilledValues, value: string) => { if (value) out[key] = value }

  set('businessName', clean(profile.name))
  set('industry', clean(profile.category))
  set('location', clean(profile.address))
  set('phone', clean(profile.phone?.value))
  set('email', clean(profile.email?.value))
  set('brandDescription', clean(profile.brand?.messaging))

  const social = profile.social_profiles ?? {}
  for (const key of ['facebook', 'instagram', 'linkedin', 'youtube', 'tiktok'] as const) {
    const url = clean(social[key])
    if (isHttp(url)) out[key] = url
  }

  const names = [...(profile.products ?? []), ...(profile.services ?? [])]
    .map((item) => clean(item?.name))
    .filter(Boolean)
  const unique = Array.from(new Set(names)).slice(0, 8)
  set('productService', unique.join(', '))
  return out
}
