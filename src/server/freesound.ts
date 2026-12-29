import { load } from 'cheerio'

/**
 * Freesound sound sourcing for Motion Director, ported from upstream video-shotcraft
 * `assets/scripts/sfx-source.py` (references/sfx-sourcing.md): search freesound.org's own pages (no API
 * key), keep only CC0 (or CC BY when the person accepts credit; never NC, Sampling+ or unknown), confirm the
 * licence on the sound's own page, and take the HQ preview mp3 from cdn.freesound.org.
 */
export const FREESOUND_SITE = 'https://freesound.org'
/**
 * The one switch for every Freesound request made on behalf of a customer (this file, the sfx route and, in
 * apps/openchatcut, the stock search and key test). Default OFF: Freesound's API terms allow free use for
 * non-commercial purposes only and commercial use needs a written agreement, and reading its pages without
 * the API is no different for a paid product. Set FREESOUND_COMMERCIAL_ENABLED=1 only once that agreement
 * exists. See docs/freesound-terms-finding.md.
 */
export const FREESOUND_DISABLED_MESSAGE = 'Freesound is disabled: no commercial agreement.'
export const isFreesoundCommercialEnabled = (env: Record<string, string | undefined> = process.env): boolean =>
  /^(1|true|yes|on)$/i.test((env.FREESOUND_COMMERCIAL_ENABLED ?? '').trim())

export const FREESOUND_UA = 'video-shotcraft/1.0 (Freesound SFX sourcing)'

export type LicensePolicy = 'cc0' | 'by'

export interface FreesoundResult {
  id: string
  title: string
  author: string
  durationSec: number
  previewUrl: string
  pageUrl: string | null
  licenseLabel: string
  downloads: number
  rating: number | null
  ratingCount: number | null
}

export interface FreesoundDetail extends FreesoundResult {
  license: string | null
  licenseUrl: string
}

const soundId = (value: string): string => {
  const v = value.replace(/^fs:/, '')
  if (!/^[1-9][0-9]*$/.test(v)) throw new Error(`Invalid Freesound id: ${value}`)
  return v
}

/** creativecommons.org licence URL → code (CC0-1.0, CC-BY-x.y), or null for anything else. */
export function licenseCode(url: string): string | null {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return null
  }
  if (!['http:', 'https:'].includes(u.protocol) || !['creativecommons.org', 'www.creativecommons.org'].includes(u.hostname)) return null
  const path = u.pathname.replace(/\/+$/, '')
  if (path === '/publicdomain/zero/1.0') return 'CC0-1.0'
  const m = path.match(/^\/licenses\/by\/(1\.0|2\.0|2\.5|3\.0|4\.0)$/)
  return m ? `CC-BY-${m[1]}` : null
}

/** Is a licence allowed by the policy? CC0 always; CC BY only with `by`. */
export const licenseAllowed = (code: string | null, policy: LicensePolicy): boolean =>
  code === 'CC0-1.0' || (policy === 'by' && Boolean(code?.startsWith('CC-BY-')))

/** A preview URL is accepted only from cdn.freesound.org, for this sound, as an mp3; the HQ one is used. */
export function previewOf(id: string, mp3: string | undefined): string {
  let u: URL
  try {
    u = new URL(mp3 ?? '')
  } catch {
    throw new Error(`Missing preview for fs:${id}`)
  }
  if (u.protocol !== 'https:' || u.hostname !== 'cdn.freesound.org' || !new RegExp(`^/previews/[0-9]+/${id}_[0-9]+-(lq|hq)\\.mp3$`).test(u.pathname)) {
    throw new Error(`Unexpected preview URL for fs:${id}`)
  }
  return u.toString().replace(/-lq\.mp3$/, '-hq.mp3')
}

type Attrs = Record<string, string | undefined>

const playerData = (attrs: Attrs, pageAuthor?: string) => {
  const id = soundId(attrs['data-sound-id'] ?? '')
  const title = attrs['data-title'] ?? ''
  const author = pageAuthor ?? attrs['data-username'] ?? ''
  const durationSec = Number(attrs['data-duration'])
  if (!title || !author || !Number.isFinite(durationSec) || durationSec <= 0) throw new Error(`Incomplete Freesound metadata for fs:${id}`)
  return { id, title, author, durationSec, previewUrl: previewOf(id, attrs['data-mp3']), downloads: Number(attrs['data-num-downloads'] ?? 0) || 0 }
}

const ratingOf = (text: string | undefined): number | null => {
  const m = (text ?? '').match(/^Average rating of ([0-9.]+)/)
  return m ? Number(m[1]) : null
}

/** The results of a freesound.org search page, in the site's relevance order. */
export function parseSearch(html: string): FreesoundResult[] {
  const $ = load(html)
  const rows: FreesoundResult[] = []
  $('.bw-search__result').each((_, block) => {
    const b = $(block)
    const player = b.find('[data-sound-id]').first()
    if (!player.length) throw new Error('Freesound search markup changed: a result has no sound metadata')
    const row = playerData(player.attr() as Attrs)
    const page = b.find('a[href]').map((_, a) => $(a).attr('href') ?? '').get().find((h) => h.endsWith(`/sounds/${row.id}/`))
    const lic = b.find('[title^="License: "]').first().attr('title')
    const rating = b.find('[aria-label^="Average rating of "]').first().attr('aria-label')
    const count = b.find('.bw-rating__count').first().text().match(/\(([0-9]+)(?: ratings?)?\)/)
    rows.push({
      ...row,
      pageUrl: page ? new URL(page, FREESOUND_SITE).toString() : null,
      licenseLabel: lic ? lic.slice('License: '.length) : 'unknown',
      rating: ratingOf(rating),
      ratingCount: count ? Number(count[1]) : null,
    })
  })
  if (!rows.length && !/no (?:sounds|results)|0 sounds|couldn't find|did not match/i.test($('body').text())) {
    throw new Error('No recognisable Freesound search results')
  }
  return rows
}

/** The search page address for a query, licence policy and length limit (upstream's filters). */
export function searchUrl(query: string, policy: LicensePolicy, maxDurationSec: number, page = 1): string {
  const filters = [policy === 'by' ? 'license:("Creative Commons 0" OR "Attribution")' : 'license:"Creative Commons 0"', `duration:[0 TO ${maxDurationSec}]`]
  return `${FREESOUND_SITE}/search/?${new URLSearchParams({ q: query, f: filters.join(' '), page: String(page), s: 'Automatic by relevance' })}`
}

/** Search results kept after the local checks (never trust the site's filter alone): licence label and length. */
export function keepResults(rows: FreesoundResult[], policy: LicensePolicy, maxDurationSec: number): FreesoundResult[] {
  const labels = new Set(['Creative Commons 0', ...(policy === 'by' ? ['Attribution'] : [])])
  return rows.filter((r) => labels.has(r.licenseLabel) && r.durationSec <= maxDurationSec)
}

/** A sound's own page: its canonical author, preview and the one licence link on it. */
export function parseDetail(html: string, id: string, finalUrl: string): FreesoundDetail {
  const $ = load(html)
  const sid = soundId(id)
  const canonical = new URL(finalUrl).pathname.match(new RegExp(`^/people/([^/]+)/sounds/${sid}/$`))
  const player = $(`[data-sound-id="${sid}"][data-mp3]`).first()
  if (!player.length || !canonical) throw new Error(`Missing canonical sound page for fs:${sid}`)
  const row = playerData(player.attr() as Attrs, decodeURIComponent(canonical[1]))
  const licenses = new Set(
    $('a[href]')
      .map((_, a) => $(a).attr('href') ?? '')
      .get()
      .filter((h) => {
        try {
          return ['creativecommons.org', 'www.creativecommons.org'].includes(new URL(h).hostname)
        } catch {
          return false
        }
      }),
  )
  if (licenses.size !== 1) throw new Error(`Missing or ambiguous licence on fs:${sid}`)
  const licenseUrl = [...licenses][0]
  const license = licenseCode(licenseUrl)
  return { ...row, pageUrl: finalUrl, licenseLabel: license ?? 'unknown', license, licenseUrl, rating: null, ratingCount: null }
}
