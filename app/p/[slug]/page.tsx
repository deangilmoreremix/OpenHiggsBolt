import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { cache } from 'react'
import { headers } from 'next/headers'
import PublicPage from './PublicPage'
import { resolvePublicContact } from '@/src/lib/landingPages/server/contactVariant.js'
import { applyVariantToPuck } from '@/src/lib/landingPages/enhance/variants.js'
import { publicExperiment, runningExperiment } from '@/src/lib/landingPages/enhance/experiments.js'
import { loadPublicPage, isPageOwner } from '@/src/lib/landingPages/server/publicAccess.js'
import { signedInUser } from '@/src/lib/landingPages/server/http'
import { buildMetadata, scheduleState, sanitizePublish } from '@/src/lib/landingPages/enhance/publishing.js'
import { sanitizeConfig, sanitizePuck, tokensFromQuery } from '@/src/lib/landingPages/templates.js'
import { filterHiddenSections } from '@/src/lib/landingPages/puck/visibilityRules.js'
import { applyOfferWindows } from '@/src/lib/landingPages/enhance/offerWindow.js'
import { contactJsonLd } from '@/src/lib/landingPages/enhance/extraSections.js'
import { protectContactEmails } from '@/src/lib/landingPages/enhance/contactSections.js'
import { CONTACT_ID_RE } from '@/src/lib/landingPages/ids.js'
import { publicQualification } from '@/src/lib/landingPages/enhance/formRules.js'

export const dynamic = 'force-dynamic'

type Props = {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

/** The signed-in viewer (only the owner matters: private pages). Anonymous when Clerk cannot say. */
async function viewerId() {
  try { return await signedInUser() } catch { return null }
}

/** One lookup per request, shared by generateMetadata and the page. Resolves a page id or a custom link name. */
const load = cache(async (key: string) => {
  const { createServerClient } = await import('@/lib/supabase')
  const db = createServerClient()
  const viewer = await viewerId()
  return { db, ...(await loadPublicPage(db, key, viewer)) }
})

/**
 * One read of ONE contact's row per request, shared by generateMetadata (the social preview picture) and the page (tokens, variant, poster).
 * Only this page's own contact resolves: an id that is not valid, not this page's, revoked or unknown gives nothing (the generic page and the generic preview).
 */
const contactOf = cache(async (pageId: string, contactId: string) => {
  const { createServerClient } = await import('@/lib/supabase')
  return resolvePublicContact(createServerClient(), pageId, contactId)
})

async function originOf() {
  const h = await headers()
  const host = (h.get('x-forwarded-host') || h.get('host') || '').split(',')[0].trim()
  if (!/^[a-z0-9.-]+(:\d+)?$/i.test(host)) return ''
  const proto = (h.get('x-forwarded-proto') || (/^(localhost|127\.)/.test(host) ? 'http' : 'https')).split(',')[0].trim()
  return /^https?$/.test(proto) ? `${proto}://${host}` : ''
}

const NOT_AVAILABLE: Metadata = { title: 'Page not available', robots: { index: false, follow: false } }

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params
  const sp = await searchParams
  try {
    const { page, decision } = await load(slug)
    if (!page) return { title: 'Page not found', robots: { index: false } }
    if (!decision.allowed) return NOT_AVAILABLE
    const personal = typeof sp.c === 'string' && CONTACT_ID_RE.test(sp.c)
    // The one thing a personal link adds to the preview: that contact's OWN validated thumbnail (a still https picture). Title and text stay the generic page's.
    const personalImage = personal ? (await contactOf(page.id, sp.c as string)).variant?.thumbnail || '' : ''
    const meta = buildMetadata(page, { personal, origin: await originOf(), personalImage }) as Metadata
    // The owner can preview a page that is not live (private, scheduled, ended): search engines must never keep it.
    if (scheduleState(sanitizePublish(page.config?.publish)) !== 'live') meta.robots = { index: false, follow: false }
    return meta
  } catch {
    return { title: 'Video' }
  }
}

/** Public landing page: /p/<slug>. No sign-in. `?c=<contactId>` personalises it from that contact's saved fields. */
export default async function Page({ params, searchParams }: Props) {
  const { slug } = await params
  const sp = await searchParams
  let loaded
  try {
    loaded = await load(slug)
  } catch {
    notFound()
  }
  const { db, page, decision } = loaded
  if (!page) notFound()
  if (!decision.allowed) {
    // Scheduled, ended, or private for this viewer. An ended page may send visitors to the owner's own https link;
    // otherwise app/p/[slug]/not-found.tsx explains it. Never a 500.
    if (decision.reason === 'expired' && decision.fallbackUrl) redirect(decision.fallbackUrl)
    notFound()
  }
  const cfg = sanitizeConfig(page.config)
  if (!cfg.puck) notFound()
  const raw = typeof sp.c === 'string' ? sp.c : ''
  const contactId = CONTACT_ID_RE.test(raw) ? raw : null
  // One read of this contact's row: allow-listed tokens and the approved variant. Revoked or unknown links get neither.
  const resolved = contactId ? await contactOf(page.id, contactId) : { tokens: {}, variant: null }
  const tokens = resolved.tokens
  // Privacy: sections hidden for this viewer (personal link, company, city, field or date rules) are removed here, before
  // the data is serialized to the browser, so their text cannot be read from the HTML. Device rules stay CSS-only (nothing
  // private). The route is force-dynamic, so date windows are decided per request and never frozen into a cached page.
  // URL tokens (?firstname=) count like on the client; a contact's saved values win.
  const query = new URLSearchParams()
  for (const [k, v] of Object.entries(sp)) if (typeof v === 'string') query.set(k, v)
  // Per-contact variant (approved headline, pictures, products, services, offer, button text) is applied to this contact's
  // copy BEFORE hiding sections, on the server only, so it is never in the generic page or another contact's HTML. Anything
  // stale, invalid or oversized falls back to the generic page.
  let puck = cfg.puck
  if (contactId) {
    try {
      const variant = resolved.variant
      if (variant) puck = sanitizePuck(applyVariantToPuck(cfg.puck, variant).data) || cfg.puck
    } catch { puck = cfg.puck }
  }
  // The clock is read once per request. An offer that has ended, or has not started yet, is removed here (its words are then not in the HTML), and the page
  // carries the offers' dates so the browser re-checks them (PublicPage). Nothing about the offer window is ever cached: the route is force-dynamic and sends no-store.
  const serverNow = Date.now()
  const data = applyOfferWindows(filterHiddenSections(puck, { tokens: { ...tokensFromQuery(query.toString()), ...tokens }, personalLink: !!contactId, now: serverNow }), serverNow)
  // A running A/B test: the HTML holds only the original page. The browser gets arm ids and weights (never the words), picks its
  // arm and fetches that one arm's changes. Personal links are never part of a test.
  const ab = contactId || scheduleState(sanitizePublish(page.config?.publish)) !== 'live' ? null : publicExperiment(runningExperiment(cfg.experiments))
  // The form questions from "Form and scoring" go to the browser; the scoring rules stay on the server.
  const qualification = publicQualification(cfg.qualification)
  // A personal link's video poster is that contact's own thumbnail when there is one (pages whose picture slot is not the hero's still get it).
  const poster = resolved.variant?.thumbnail || page.poster_url || null
  const pub = { id: page.id, title: page.title, video_url: page.video_url, poster_url: poster, duration: page.duration ?? null, ...(qualification ? { qualification } : {}) }
  // The business's own contact details (VP-022): schema.org LocalBusiness for exactly what the section shows, worked out here before a protected email is taken out of the data.
  const contactLd = contactJsonLd(data)
  // `?preview=1` is honoured ONLY for the page's signed-in owner looking at a personal link: that visit is not recorded. Anyone else (signed out, another account) gets the
  // normal page and is recorded as usual; the flag changes nothing else, and no extra data is read or sent.
  const previewing = !!contactId && sp.preview === '1' && await isPageOwner(db, page.id, await viewerId())
  return <PublicPage page={pub} data={protectContactEmails(data)} contactLd={contactLd} contactId={contactId} tokens={tokens} ab={ab} serverNow={serverNow} {...(previewing ? { previewing: true } : {})} />
}
