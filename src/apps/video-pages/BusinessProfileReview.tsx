'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { Check, X, ShieldCheck, ImageOff } from 'lucide-react'
import { approveProfile, editBusinessField, addManualItem, editItem, removeItem, linkedItemOf, assetCategoryCounts, publishable, setTestimonialPermission, RIGHTS, PROFILE_LIMITS } from '@/src/lib/landingPages/enhance/businessProfile.js'
import { approvedView } from '@/src/lib/landingPages/enhance/approvedView.js'
import { suggestTone, TONE_GUIDE } from '@/src/lib/landingPages/enhance/brand.js'
import { ui } from './ui'
import Disclosure from './Disclosure'
import { useAssetAnalysis, AssetCheckBar, ColourSuggestions } from './AssetChecks'

const FIELDS: { key: string; label: string }[] = [
  { key: 'name', label: 'Business name' }, { key: 'tagline', label: 'Tagline' }, { key: 'description', label: 'Description' },
  { key: 'industry', label: 'Industry' }, { key: 'phone', label: 'Phone' }, { key: 'email', label: 'Email' },
  { key: 'address', label: 'Address' }, { key: 'hours', label: 'Opening hours' },
]
const RIGHTS_LABEL: Record<string, string> = { unreviewed: 'Not checked yet', owned: 'I own it', licensed: 'I have a licence', third_party: 'Belongs to someone else', rejected: 'Do not use' }
const BRAND_ROWS: { key: string; label: string }[] = [
  { key: 'messaging', label: 'Brand messaging' }, { key: 'toneOfVoice', label: 'Tone of voice found on your website' }, { key: 'personality', label: 'Brand personality' },
  { key: 'headline', label: 'Headline' }, { key: 'slogan', label: 'Slogan' }, { key: 'fonts', label: 'Fonts' },
]
const EXTRA_GROUPS: { key: string; title: string }[] = [
  { key: 'jobs', title: 'Jobs' }, { key: 'menuItems', title: 'Menu items' }, { key: 'listings', title: 'Listings' }, { key: 'credentials', title: 'Credentials and awards' },
]
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return '' } }

export { approvedView }

const withItem = (p: any, coll: string, id: string, patch: any) => ({ ...p, [coll]: (p[coll] || []).map((i: any) => (i.id === id ? { ...i, ...patch } : i)) })
const unapprove = (p: any, id: string) => ({ ...p, approvedFields: (p.approvedFields || []).filter((f: string) => f !== id) })

function Source({ f }: { f: any }) {
  if (!f) return null
  const label = f.method === 'manual' ? 'typed by you' : f.kind === 'suggested' ? 'our suggestion' : f.kind === 'inferred' ? 'worked out' : host(f.sourceUrl) ? `from ${host(f.sourceUrl)}` : 'from your website'
  const pct = typeof f.confidence === 'number' ? ` · ${Math.round(f.confidence * 100)}% sure` : ''
  return <span className="text-[10px] text-white/40">{label}{pct}</span>
}

/** The page's tone of voice: the owner picks it; a guess from the website is offered as a suggestion, never applied by itself. */
export function ToneField({ profile, value, onChange }: { profile: any; value: string; onChange: (tone: string) => void }) {
  const guess = suggestTone(profile) as { tone: string; evidence: number; note: string }
  return (
    <div className="grid gap-1 text-xs">
      <label className="grid gap-1"><span className={ui.label}>Tone of voice</span>
        <select aria-label="Tone of voice" className={ui.input} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Not set</option>
          {Object.keys(TONE_GUIDE).map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </label>
      {value ? <p className="text-[11px] text-white/50">{(TONE_GUIDE as any)[value]}</p> : null}
      {guess.tone ? (
        <p data-tone-suggestion className="text-[11px] text-white/50 flex flex-wrap items-center gap-2">
          <span>Our guess from your website: {guess.tone} (worked out from {guess.evidence} matching words, so it may be wrong).</span>
          {guess.tone !== value ? <button type="button" className="underline text-white" onClick={() => onChange(guess.tone)}>Use {guess.tone}</button> : <span className="text-primary">You are using it.</span>}
        </p>
      ) : <p className="text-[11px] text-white/40">{guess.note}</p>}
    </div>
  )
}

/**
 * Customer quotes found on the website. A quote can be used only after the owner says they have the customer's
 * permission; taking permission away un-approves it. Nothing here is ever ticked for them.
 */
export function Testimonials({ profile, onChange, as: Wrap = 'div' }: { profile: any; onChange: (next: any) => void; as?: 'div' | 'fieldset' }) {
  const quotes: any[] = profile?.testimonials || []
  if (!quotes.length) return null
  const toggle = (id: string, on: boolean) => onChange(on ? approveProfile(profile, [id]) : withItem(profile, 'testimonials', id, { approved: false }))
  const inner = (
    <>
      {Wrap === 'fieldset' ? <legend className={`${ui.label} px-1`}>Customer quotes</legend> : <div className={ui.label} id="bp-quotes">Customer quotes from your website</div>}
      <p className="text-[11px] text-white/40 mb-2">A quote is shown only when you confirm you have the customer&apos;s permission and choose to use it.</p>
      <ul className="grid gap-3">
        {quotes.map((t) => (
          <li key={t.id} data-testimonial={t.id} data-usable={t.approved && t.permission === 'granted' ? 'true' : 'false'} className="grid gap-1 min-w-0">
            <blockquote className="text-xs text-white/80 break-words">&ldquo;{t.quote}&rdquo;{t.by ? <span className="text-white/50"> {t.by}</span> : null}</blockquote>
            <Source f={t.provenance} />
            <label className="flex items-start gap-2 text-xs text-white/70"><input type="checkbox" className="mt-0.5" aria-label="I have permission to show this quote" checked={t.permission === 'granted'} onChange={(e) => onChange(setTestimonialPermission(profile, t.id, e.target.checked))} /><span>I have this customer&apos;s permission to show this quote</span></label>
            <label className="flex items-start gap-2 text-xs text-white/70"><input type="checkbox" className="mt-0.5" aria-label="Use this quote" disabled={t.permission !== 'granted'} checked={!!t.approved && t.permission === 'granted'} onChange={(e) => toggle(t.id, e.target.checked)} /><span>{t.permission === 'granted' ? 'Use this quote' : 'Use this quote (needs permission first)'}</span></label>
          </li>
        ))}
      </ul>
    </>
  )
  return Wrap === 'fieldset' ? <fieldset className={`${ui.panel} min-w-0`}>{inner}</fieldset> : <div role="group" aria-labelledby="bp-quotes" className={`${ui.panel} min-w-0`}>{inner}</div>
}


/** A source that can be opened: the page the fact was read from. */
function SourceLink({ f }: { f: any }) {
  if (!f) return null
  const h = host(f.sourceUrl)
  const pct = typeof f.confidence === 'number' ? ` · ${Math.round(f.confidence * 100)}% sure` : ''
  return (
    <span className="text-[10px] text-white/40 break-words">
      {h ? <>from <a href={f.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">{h}</a></> : 'from your website'}{pct}
    </span>
  )
}

/**
 * What the website reader found beyond the basics: selling points, calls to action, videos, social links, the brand's
 * wording and fonts, and other facts (jobs, menu items, listings, credentials). Each fact shows where it came from and
 * has its own tick; nothing is ticked for the owner.
 */
export function WorkerFacts({ profile, onChange }: { profile: any; onChange: (next: any) => void }) {
  const approvedExtra = new Set<string>(profile?.approvedExtras || [])
  const setItem = (coll: string, id: string, patch: any) => onChange(coll.startsWith('extras.')
    ? { ...profile, extras: { ...profile.extras, [coll.slice(7)]: (profile.extras?.[coll.slice(7)] || []).map((i: any) => (i.id === id ? { ...i, ...patch } : i)) } }
    : withItem(profile, coll, id, patch))
  const toggleItem = (coll: string, id: string, on: boolean) => (on ? onChange(approveProfile(profile, [id])) : setItem(coll, id, { approved: false }))
  const toggleExtra = (id: string, on: boolean) => onChange(on ? approveProfile(profile, [id]) : { ...profile, approvedExtras: (profile.approvedExtras || []).filter((x: string) => x !== id) })
  const setRights = (id: string, rights: string) => setItem('videos', id, { rights, rejected: rights === 'rejected', ...(rights === 'rejected' ? { approved: false } : {}) })

  const row = (key: string, id: string, checked: boolean, label: string, body: ReactNode, onTick: (on: boolean) => void, disabled?: boolean) => (
    <li key={key} data-worker-fact={id} className="flex items-start gap-3 min-w-0">
      <input type="checkbox" aria-label={label} className="mt-1" checked={checked} disabled={disabled} onChange={(e) => onTick(e.target.checked)} />
      <div className="flex-1 min-w-0 grid gap-1">{body}</div>
    </li>
  )
  const text = (t: string, sub?: string) => <><span className="text-xs text-white/80 break-words">{t}</span>{sub ? <span className="text-[11px] text-white/50 break-words">{sub}</span> : null}</>

  const points: any[] = profile?.sellingPoints || []
  const ctas: any[] = profile?.ctas || []
  const videos: any[] = profile?.videos || []
  const ratings: any[] = profile?.ratings || []
  const events: any[] = profile?.events || []
  const team: any[] = profile?.team || []
  const headlines: any[] = profile?.headlines || []
  const hints: any[] = profile?.industryHints || []
  const social = Object.entries(profile?.socialProfiles || {}) as [string, string][]
  const tagline = profile?.business?.tagline?.value
  const brandRows = BRAND_ROWS.map((r) => ({ ...r, value: Array.isArray(profile?.brand?.[r.key]) ? profile.brand[r.key].join(', ') : String(profile?.brand?.[r.key] || '') }))
    .filter((r) => r.value && !(r.key === 'slogan' && r.value === tagline))
  const extras = EXTRA_GROUPS.map((g) => ({ ...g, items: (profile?.extras?.[g.key] || []) as any[] })).filter((g) => g.items.length)
  const websiteSource = { sourceUrl: profile?.website, method: 'worker', kind: 'observed' }
  const meta = profile?.workerMeta
  if (!points.length && !ratings.length && !events.length && !team.length && !headlines.length && !hints.length && !ctas.length && !videos.length && !social.length && !brandRows.length && !extras.length && !meta) return null

  return (
    <div data-worker-facts className="grid gap-3 min-w-0">
      {points.length ? (
        <Disclosure title="Selling points" hint={`${points.length}`}>
          <p className="text-[11px] text-white/40 mb-2">Claims the website makes about the business. Tick only the ones that are true today.</p>
          <ul className="grid gap-2">{points.map((it) => row(it.id, it.id, !!it.approved, `Use selling point: ${it.text}`, <>{text(it.text, it.kind && it.kind !== 'other' ? it.kind : undefined)}<SourceLink f={it.provenance} /></>, (on) => toggleItem('sellingPoints', it.id, on)))}</ul>
        </Disclosure>
      ) : null}
      {ctas.length ? (
        <Disclosure title="Calls to action" hint={`${ctas.length}`}>
          <p className="text-[11px] text-white/40 mb-2">Buttons and links the website uses to send people to the business. They are never put on your page by themselves.</p>
          <ul className="grid gap-2">{ctas.map((it) => row(it.id, it.id, !!it.approved, `Use link: ${it.text || it.url}`, <>{text(it.text || it.url, `${it.intent} · ${it.url}`)}<SourceLink f={it.provenance} /></>, (on) => toggleItem('ctas', it.id, on)))}</ul>
        </Disclosure>
      ) : null}
      {videos.length ? (
        <Disclosure title="Videos" hint={`${videos.length}`}>
          <p className="text-[11px] text-white/40 mb-2">A video can be used only when you approve it and say you own it or have a licence.</p>
          <ul className="grid gap-3">{videos.map((it) => {
            const ready = !!it.approved && ['owned', 'licensed'].includes(it.rights) && !it.rejected
            return row(it.id, it.id, !!it.approved, `Use video: ${host(it.url) || it.url}`, <>
              {text(it.url)}
              <SourceLink f={it.provenance} />
              <label className="grid gap-1"><span className="sr-only">Rights for this video</span>
                <select className={`${ui.input} min-w-0`} value={it.rights || 'unreviewed'} onChange={(e) => setRights(it.id, e.target.value)}>
                  {RIGHTS.map((r: string) => <option key={r} value={r}>{RIGHTS_LABEL[r] || r}</option>)}
                </select>
              </label>
              <div data-usable={ready ? 'true' : 'false'} className={`text-[10px] ${ready ? 'text-emerald-300' : 'text-white/40'}`}>{ready ? 'Ready to use' : it.approved ? 'Confirm your rights to use it' : 'Not approved'}</div>
            </>, (on) => toggleItem('videos', it.id, on), !!it.rejected)
          })}</ul>
        </Disclosure>
      ) : null}
      {ratings.length ? (
        <Disclosure title="Published ratings" hint={`${ratings.length}`}>
          <p className="text-[11px] text-white/40 mb-2">Ratings exactly as the website publishes them. They are shown here for you to check and are never turned into claims on your page by themselves.</p>
          <ul className="grid gap-2">{ratings.map((it) => row(it.id, it.id, !!it.approved, `Use rating: ${it.label}`, <>
            {text(it.label, [it.itemName, it.kind].filter(Boolean).join(' · ') || undefined)}
            <span data-rating-label className="text-[10px] text-amber-200/80">{it.publishedBy === 'third_party' ? `Published by ${it.sourceName || 'a third party'}, not checked by us` : 'Published by the site, not checked by us'}</span>
            <SourceLink f={it.provenance} />
          </>, (on) => toggleItem('ratings', it.id, on)))}</ul>
        </Disclosure>
      ) : null}
      {events.length ? (
        <Disclosure title="Events" hint={`${events.length}`}>
          <ul className="grid gap-2">{events.map((it) => row(it.id, it.id, !!it.approved, `Use event: ${it.name}`, <>{text(it.name, [it.startDate, it.location, it.status].filter(Boolean).join(' · ') || undefined)}{it.url ? <a href={it.url} target="_blank" rel="noopener noreferrer" className="text-[11px] text-white/60 underline break-all">{it.url}</a> : null}<SourceLink f={it.provenance} /></>, (on) => toggleItem('events', it.id, on)))}</ul>
        </Disclosure>
      ) : null}
      {team.length ? (
        <Disclosure title="Team members" hint={`${team.length}`}>
          <p className="text-[11px] text-white/40 mb-2">Name and role only, as listed on the website. Tick only people who are happy to be named.</p>
          <ul className="grid gap-2">{team.map((it) => row(it.id, it.id, !!it.approved, `Use team member: ${it.name}`, <>{text(it.name, it.role || undefined)}<SourceLink f={it.provenance} /></>, (on) => toggleItem('team', it.id, on)))}</ul>
        </Disclosure>
      ) : null}
      {headlines.length ? (
        <Disclosure title="Headlines" hint={`${headlines.length}`}>
          <ul className="grid gap-2">{headlines.map((it) => row(it.id, it.id, !!it.approved, `Use headline: ${it.text}`, <>{text(it.text, it.subtext || undefined)}<SourceLink f={it.provenance} /></>, (on) => toggleItem('headlines', it.id, on)))}</ul>
        </Disclosure>
      ) : null}
      {hints.length ? (
        <Disclosure title="Industry hints" hint={`${hints.length}`}>
          <p className="text-[11px] text-white/40 mb-2">What kind of business the website suggests this is. It does not change your industry unless you type it.</p>
          <ul className="grid gap-2">{hints.map((it) => row(it.id, it.id, !!it.approved, `Use industry hint: ${it.label}`, <>{text(it.label, it.kind || undefined)}<SourceLink f={it.provenance} /></>, (on) => toggleItem('industryHints', it.id, on)))}</ul>
        </Disclosure>
      ) : null}
      {social.length ? (
        <Disclosure title="Social profiles" hint={`${social.length}`}>
          <ul className="grid gap-2">{social.map(([k, url]) => row(k, `social.${k}`, approvedExtra.has(`social.${k}`), `Use ${k} profile`, <>{text(k.charAt(0).toUpperCase() + k.slice(1))}<a href={url} target="_blank" rel="noopener noreferrer" className="text-[11px] text-white/60 underline break-all">{url}</a><SourceLink f={websiteSource} /></>, (on) => toggleExtra(`social.${k}`, on)))}</ul>
        </Disclosure>
      ) : null}
      {brandRows.length ? (
        <Disclosure title="Brand wording and fonts" hint={`${brandRows.length}`}>
          <p className="text-[11px] text-white/40 mb-2">Read from the website. This does not change the tone you choose for your page.</p>
          <ul className="grid gap-2">{brandRows.map((r) => row(r.key, `brand.${r.key}`, approvedExtra.has(`brand.${r.key}`), `Use ${r.label.toLowerCase()}`, <><span className={ui.label}>{r.label}</span>{text(r.value)}<SourceLink f={profile?.brand?.source || websiteSource} /></>, (on) => toggleExtra(`brand.${r.key}`, on)))}</ul>
        </Disclosure>
      ) : null}
      {extras.map((g) => (
        <Disclosure key={g.key} title={g.title} hint={`${g.items.length}`}>
          <ul className="grid gap-2">{g.items.map((it) => row(it.id, it.id, !!it.approved, `Use ${it.label}`, <>{text(it.label, it.detail || undefined)}{it.url ? <a href={it.url} target="_blank" rel="noopener noreferrer" className="text-[11px] text-white/60 underline break-all">{it.url}</a> : null}<SourceLink f={it.provenance} /></>, (on) => toggleItem(`extras.${g.key}`, it.id, on)))}</ul>
        </Disclosure>
      ))}
      {meta ? <p data-worker-meta className="text-[10px] text-white/40">Read{meta.extractedAt ? ` on ${meta.extractedAt.slice(0, 10)}` : ''}{meta.extractionMethod ? ` with ${meta.extractionMethod}` : ''}{meta.multiLocation ? ' · several branches found' : ''}. This is information only; it is never shown on a page.</p> : null}
    </div>
  )
}

/** A small "add your own" row for a list the website left empty or incomplete. */
function AddItem({ word, onAdd }: { word: string; onAdd: (name: string) => void }) {
  const [v, setV] = useState('')
  const add = () => { if (v.trim()) { onAdd(v); setV('') } }
  return (
    <div data-add-item={word} className="flex flex-wrap items-end gap-2 mt-2">
      <label className="grid gap-1 flex-1 min-w-[10rem]"><span className="text-[10px] text-white/40">Add a {word}</span>
        <input className={ui.input} aria-label={`Add a ${word}`} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} />
      </label>
      <button type="button" className={ui.ghost} disabled={!v.trim()} onClick={add}>Add</button>
    </div>
  )
}

function Draft({ id, label, value, onCommit, area }: { id: string; label: string; value: string; onCommit: (v: string) => void; area?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft ?? value
  const common = { id, value: shown, className: ui.input, onChange: (e: any) => setDraft(e.target.value), onBlur: () => { if (draft !== null && draft !== value) onCommit(draft); setDraft(null) } }
  return <label htmlFor={id} className="grid gap-1"><span className={ui.label}>{label}</span>{area ? <textarea rows={2} {...common} /> : <input {...common} />}</label>
}

const CATEGORY_LABEL: Record<string, string> = { logo: 'Logo', hero: 'Hero', gallery: 'Gallery', product: 'Product', service: 'Service', completed_work: 'Completed work', storefront: 'Storefront', office: 'Office', branded_vehicle: 'Vehicle', team: 'Team', person: 'People', brand: 'Brand', video: 'Video', other: 'Other' }

/** A small picture that says so, instead of a broken box, when its address does not load. */
function Thumb({ src, alt }: { src: string; alt: string }) {
  const [bad, setBad] = useState(false)
  if (bad) return <span data-thumb-broken className="h-14 w-14 rounded bg-black text-[9px] text-red-400 flex items-center justify-center text-center">Picture unavailable</span>
  return <img src={src} alt={alt} loading="lazy" onError={() => setBad(true)} className="h-14 w-14 rounded bg-black object-cover" />
}

/**
 * Products or services found on the website (or typed in): each shows what was published (name, description, price, pictures,
 * the page it came from and when it was read) and can be edited, approved or removed. A price that was not published stays
 * empty; nothing is filled in for the owner.
 */
function CatalogList({ profile, coll, onChange }: { profile: any; coll: 'products' | 'services'; onChange: (next: any) => void }) {
  const one = coll === 'products' ? 'product' : 'service'
  const title = coll === 'products' ? 'Products' : 'Services'
  const items: any[] = profile[coll] || []
  const toggle = (id: string, on: boolean) => onChange(on ? approveProfile(profile, [id]) : withItem(profile, coll, id, { approved: false }))
  const pictures = (id: string) => (profile.assets || []).filter((a: any) => a.linkedTo?.coll === coll && a.linkedTo.id === id)
  return (
    <fieldset data-catalog={coll} className={`${ui.panel} min-w-0`}>
      <legend className={`${ui.label} px-1`}>{title} ({items.length})</legend>
      {!items.length ? <p className="text-[11px] text-white/40 mb-2">None were found on the website. Add yours below, or leave it empty.</p> : null}
      <ul className="grid gap-3">
        {items.map((it: any) => {
          const when = String(it.provenance?.observedAt || '').slice(0, 10)
          const imgs: string[] = it.images?.length ? it.images : it.image ? [it.image] : []
          const linked = pictures(it.id)
          return (
            <li key={it.id} data-catalog-item={it.id} data-usable={it.approved ? 'true' : 'false'} className="flex items-start gap-3 min-w-0 rounded-lg border border-white/10 p-2">
              <input type="checkbox" aria-label={`Use ${it.name}`} checked={!!it.approved} onChange={(e) => toggle(it.id, e.target.checked)} className="mt-2" />
              <div className="flex-1 min-w-0 grid gap-1.5">
                <Draft id={`bp-${it.id}`} label={`${title.slice(0, -1)} name`} value={it.name} onCommit={(v) => onChange(editItem(profile, coll, it.id, { name: v }))} />
                <Draft id={`bp-${it.id}-desc`} label="Description" area value={it.description || ''} onCommit={(v) => onChange(editItem(profile, coll, it.id, { description: v }))} />
                <div className="flex flex-wrap gap-2">
                  <div className="w-28"><Draft id={`bp-${it.id}-price`} label="Price" value={it.price == null ? '' : String(it.price)} onCommit={(v) => onChange(editItem(profile, coll, it.id, { price: v }))} /></div>
                  <div className="w-20"><Draft id={`bp-${it.id}-cur`} label="Currency" value={it.currency || ''} onCommit={(v) => onChange(editItem(profile, coll, it.id, { currency: v }))} /></div>
                </div>
                {it.price == null ? <span data-no-price className="text-[10px] text-white/40">No price was published. Leave it empty if you do not want one shown.</span>
                  : <span data-price-shown className="text-[10px] text-white/50">Shown as: {it.priceText || `${it.currency ? `${it.currency} ` : ''}${it.price}`}</span>}
                {imgs.length ? <div data-item-images className="flex flex-wrap gap-1">{imgs.map((u) => <Thumb key={u} src={u} alt={`${it.name}`} />)}</div> : null}
                {linked.length ? <span data-item-linked className="text-[10px] text-white/40">{linked.length} picture{linked.length === 1 ? '' : 's'} from the website {linked.length === 1 ? 'is' : 'are'} linked to this {one}. Approve them in Pictures.</span> : null}
                <span className="text-[10px] text-white/40 break-words">
                  <Source f={it.provenance} />{when ? ` · read ${when}` : ''}
                  {it.url ? <> · <a href={it.url} target="_blank" rel="noopener noreferrer" className="underline">its page</a></> : null}
                </span>
                <div><button type="button" className={ui.ghost} aria-label={`Remove ${it.name}`} onClick={() => onChange(removeItem(profile, coll, it.id))}><X size={12} /> Remove</button></div>
              </div>
            </li>
          )
        })}
      </ul>
      <AddItem word={one} onAdd={(name) => onChange(addManualItem(profile, coll, name))} />
    </fieldset>
  )
}

export default function BusinessProfileReview({ profile, onChange, onApprove, approveLabel = 'Use this profile', busy }: {
  profile: any
  onChange: (next: any) => void
  onApprove?: (profile: any) => void
  approveLabel?: string
  busy?: boolean
}) {
  // A picture that cannot be loaded is marked unusable and un-approved, all at once (several can fail in the same moment).
  const [failed, setFailed] = useState<string[]>([])
  const [filter, setFilter] = useState<string>('all')   // picture category shown in the grid
  useEffect(() => {
    const todo = failed.filter((id) => (profile?.assets || []).some((a: any) => a.id === id && !a.broken))
    if (!todo.length) return
    onChange({ ...profile, assets: profile.assets.map((a: any) => (todo.includes(a.id) ? { ...a, broken: true, approved: false } : a)) })
  }, [failed, profile]) // eslint-disable-line react-hooks/exhaustive-deps
  const analysis = useAssetAnalysis(profile)
  if (!profile) return null
  const usable = new Set(publishable(profile).assets.map((a: any) => a.id))
  const approvedText = new Set<string>(profile.approvedFields || [])
  const toggleField = (path: string, on: boolean) => onChange(on ? approveProfile(profile, [path]) : unapprove(profile, path))
  const toggleItem = (coll: string, id: string, on: boolean) => onChange(on ? approveProfile(profile, [id]) : withItem(profile, coll, id, { approved: false }))
  const setRights = (id: string, rights: string) => onChange(withItem(profile, 'assets', id, { rights, rejected: rights === 'rejected', ...(rights === 'rejected' ? { approved: false } : {}) }))
  const reject = (a: any) => onChange(withItem(profile, 'assets', a.id, a.rejected ? { rejected: false, rights: 'unreviewed' } : { rejected: true, approved: false, rights: 'rejected' }))
  const approveAll = () => {
    const ids = [...FIELDS.filter((f) => profile.business?.[f.key]).map((f) => `business.${f.key}`), ...['products', 'services', 'offers', 'locations'].flatMap((c) => (profile[c] || []).map((i: any) => i.id))]
    onChange(approveProfile(profile, ids))
  }
  const renameItem = (coll: string, id: string, name: string) => onChange({ ...withItem(profile, coll, id, { name: name.trim().slice(0, 120) }), manual: { ...(profile.manual || {}), [`${coll}.${id}`]: true } })

  const list = (coll: 'offers' | 'locations', title: string, extra?: (it: any) => ReactNode) => (
    <fieldset className={`${ui.panel} min-w-0`}>
      <legend className={`${ui.label} px-1`}>{title}</legend>
      {!(profile[coll] || []).length ? <p className="text-[11px] text-white/40 mb-2">None were found on the website. Add yours below, or leave it empty.</p> : null}
      <ul className="grid gap-2">
        {(profile[coll] || []).map((it: any) => (
          <li key={it.id} className="flex items-start gap-3 min-w-0">
            <input type="checkbox" aria-label={`Use ${it.name}`} checked={!!it.approved} onChange={(e) => toggleItem(coll, it.id, e.target.checked)} className="mt-2" />
            <div className="flex-1 min-w-0 grid gap-1">
              <Draft id={`bp-${it.id}`} label={`${title === 'Offers' ? 'Offer' : title === 'Branches' ? 'Branch' : title.slice(0, -1)} name`} value={it.name} onCommit={(v) => renameItem(coll, it.id, v)} />
              {extra ? extra(it) : null}
              <Source f={it.provenance} />
            </div>
          </li>
        ))}
      </ul>
      <AddItem word={title === 'Branches' ? 'branch' : title.slice(0, -1).toLowerCase()} onAdd={(name) => onChange(addManualItem(profile, coll, name))} />
    </fieldset>
  )
  const offerFacts = (o: any) => (
    <p className="text-[11px] text-white/50 break-words">{[o.terms, o.endsAt ? `Ends ${o.endsAt}${Date.parse(o.endsAt) < Date.now() ? ' (already over)' : ''}` : 'No end date was found on the website'].filter(Boolean).join(' · ')}</p>
  )
  const branchFacts = (l: any) => {
    const t = [l.address, l.phone, l.hours].filter(Boolean).join(' · ')
    return t ? <p className="text-[11px] text-white/50 break-words">{t}</p> : null
  }
  return (
    <section data-business-profile-review aria-label="Business profile review" className="grid gap-4">
      <div role="note" className={`${ui.panel} flex gap-2 text-xs text-white/70`}>
        <ShieldCheck size={14} className="mt-0.5 shrink-0 text-primary" />
        <span>Nothing is added to your page until you approve it. Check each item, fix what is wrong, and confirm you may use each picture.</span>
      </div>
      {profile.warnings?.length ? <ul className="text-xs text-amber-300 grid gap-1">{profile.warnings.map((w: string) => <li key={w}>{w}</li>)}</ul> : null}

      <fieldset className={`${ui.panel} grid gap-3 min-w-0`}>
        <legend className={`${ui.label} px-1`}>About the business</legend>
        {FIELDS.map((f) => {
          const fact = profile.business?.[f.key]
          const path = `business.${f.key}`
          return (
            <div key={f.key} className="flex items-start gap-3">
              <input type="checkbox" aria-label={`Use ${f.label.toLowerCase()}`} disabled={!fact} checked={approvedText.has(path) && !!fact} onChange={(e) => toggleField(path, e.target.checked)} className="mt-7" />
              <div className="flex-1 min-w-0 grid gap-1">
                <Draft id={`bp-field-${f.key}`} label={f.label} value={fact?.value ?? ''} area={f.key === 'description'} onCommit={(v) => onChange(editBusinessField(profile, f.key, v))} />
                <Source f={fact} />
              </div>
            </div>
          )
        })}
      </fieldset>
      <CatalogList profile={profile} coll="services" onChange={onChange} />
      <CatalogList profile={profile} coll="products" onChange={onChange} />
      {list('offers', 'Offers', offerFacts)}
      {list('locations', 'Branches', branchFacts)}
      <Testimonials profile={profile} onChange={onChange} as="fieldset" />
      <WorkerFacts profile={profile} onChange={onChange} />

      <fieldset className={`${ui.panel} min-w-0`}>
        <legend className={`${ui.label} px-1`}>Pictures ({(profile.assets || []).length} of up to {PROFILE_LIMITS.assets})</legend>
        {!(profile.assets || []).length ? <p className="text-xs text-white/40">No pictures were found.</p> : null}
        <p className="text-[11px] text-white/40 mb-3">A picture can be used only when you approve it and say you own it or have a licence.</p>
        {(profile.assets || []).some((a: any) => a.type === 'image') ? <AssetCheckBar analysis={analysis} /> : null}
        <ColourSuggestions analysis={analysis} profile={profile} onChange={onChange} />
        {(profile.assets || []).length > 1 ? (
          <div role="group" aria-label="Filter pictures by kind" data-asset-filter className="flex flex-wrap gap-1 mb-3">
            <button type="button" aria-pressed={filter === 'all'} className={ui.ghost} onClick={() => setFilter('all')}>All ({(profile.assets || []).length})</button>
            {assetCategoryCounts(profile).map(([cat, n]: [string, number]) => (
              <button key={cat} type="button" aria-pressed={filter === cat} data-filter-category={cat} className={ui.ghost} onClick={() => setFilter(cat)}>{CATEGORY_LABEL[cat] || cat} ({n})</button>
            ))}
          </div>
        ) : null}
        <ul className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))]">
          {(profile.assets || []).filter((a: any) => filter === 'all' || a.category === filter).map((a: any) => (
            <li key={a.id} data-asset={a.id} data-usable={usable.has(a.id) ? 'true' : 'false'} data-broken={a.broken ? 'true' : undefined} className={`min-w-0 rounded-lg border p-2 grid gap-2 ${a.rejected || a.broken ? 'border-red-500/30 opacity-60' : 'border-white/10'}`}>
              {a.type === 'image' && a.broken ? <div className="h-24 w-full rounded bg-black text-[10px] text-red-400 flex items-center justify-center gap-1"><ImageOff size={12} /> Picture unavailable</div> : null}
              {a.type === 'image' ? <img src={a.previewUrl || a.url} alt={a.alt || ''} loading="lazy" onError={() => setFailed((f) => (f.includes(a.id) ? f : [...f, a.id]))} className={a.broken ? 'hidden' : 'h-24 w-full rounded bg-black object-cover'} />
                : <div className="h-24 w-full rounded bg-black text-[10px] text-white/40 flex items-center justify-center">Video</div>}
              <div data-asset-meta className="text-[10px] text-white/50 grid gap-0.5 min-w-0">
                <span className="truncate">{(CATEGORY_LABEL[a.category] || a.category).toLowerCase()}{a.width && a.height ? ` · ${a.width}×${a.height}` : ''}{typeof a.provenance?.confidence === 'number' ? ` · ${Math.round(a.provenance.confidence * 100)}%` : ''}</span>
                {a.sourcePage || a.provenance?.sourceUrl ? <a href={a.sourcePage || a.provenance.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline truncate">from {host(a.sourcePage || a.provenance.sourceUrl) || 'the website'}</a> : null}
                {(() => { const l = linkedItemOf(profile, a); return l ? <span data-asset-link className="truncate text-white/70">Picture of {l.coll === 'products' ? 'product' : 'service'}: {l.name}</span> : null })()}
              </div>
              <label className="grid gap-1"><span className="sr-only">Rights for this picture</span>
                <select className={`${ui.input} min-w-0`} value={a.rights} onChange={(e) => setRights(a.id, e.target.value)}>
                  {RIGHTS.map((r: string) => <option key={r} value={r}>{RIGHTS_LABEL[r] || r}</option>)}
                </select>
              </label>
              <div className="flex flex-wrap gap-1">
                <button type="button" aria-pressed={!!a.approved} disabled={!!a.rejected || !!a.broken} className={ui.ghost} onClick={() => toggleItem('assets', a.id, !a.approved)}><Check size={12} /> {a.approved ? 'Approved' : 'Approve'}</button>
                <button type="button" aria-pressed={!!a.rejected} className={ui.ghost} onClick={() => reject(a)}><X size={12} /> {a.rejected ? 'Undo' : 'Reject'}</button>
              </div>
              {analysis.notes[a.id] ? (
                <ul data-asset-notes={a.id} className="text-[10px] text-white/50 grid gap-0.5">
                  {analysis.notes[a.id].unreadable ? <li>Could not read this picture here.</li> : null}
                  {analysis.notes[a.id].size ? <li>{analysis.notes[a.id].size}{analysis.notes[a.id].shape ? `, ${analysis.notes[a.id].shape}` : ''}{(a.isSiteLogo || a.category === 'logo') ? (analysis.notes[a.id].transparent ? ', see-through background' : ', solid background') : ''}</li> : null}
                  {analysis.notes[a.id].bestLogo ? <li className="text-emerald-300">Best logo for {analysis.notes[a.id].bestLogo === 'both' ? 'light and dark pages' : `${analysis.notes[a.id].bestLogo} pages`}</li> : null}
                  {analysis.notes[a.id].duplicateOf ? <li className="text-amber-300">Looks the same as another picture here.</li> : null}
                  {analysis.notes[a.id].warnings.filter((w: string) => !/looks the same/i.test(w)).map((w: string) => <li key={w} className="text-amber-300">{w}</li>)}
                </ul>
              ) : null}
              <div className={`text-[10px] ${usable.has(a.id) ? 'text-emerald-300' : 'text-white/40'}`}>{usable.has(a.id) ? 'Ready to use' : a.broken ? 'Could not load this picture. It will not be used.' : a.approved ? 'Confirm your rights to use it' : 'Not approved'}</div>
            </li>
          ))}
        </ul>
      </fieldset>

      <div className="flex flex-wrap gap-2">
        <button type="button" className={ui.ghost} onClick={approveAll}>Approve all text</button>
        {onApprove ? <button type="button" className={ui.primary} disabled={busy} onClick={() => onApprove(profile)}>{approveLabel}</button> : null}
      </div>
    </section>
  )
}
