'use client'

// Task 03 review sections: VP-007 videos, VP-008 offers, VP-009 contact details. Each fact shows where it was read and when, and has its
// own approval. Nothing is ticked for the owner and nothing unapproved reaches a page (see approvedView).
import { useState } from 'react'
import { X, Plus, ShieldAlert } from 'lucide-react'
import {
  approveProfile, editBusinessField, editFaq, addFaq, validateBusinessField, removeItem, addManualItem, editOffer, editVideo, addVideoByUrl, setVideoRights, addContact, editContact,
  confirmOwnAddress, needsOwnConfirmation, personalBusinessEmail, profileCountry, RIGHTS, PROFILE_LIMITS,
} from '@/src/lib/landingPages/enhance/businessProfile.js'
import { offerStatus, offerStatusLabel, videoKindLabel, videoPlayerSource, PROVIDER_LABEL, validatePhone, contactDisplay, CONTACT_KINDS, CONTACT_KIND_LABEL } from '@/src/lib/landingPages/enhance/factUtils.js'
import { ui } from './ui'

const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return '' } }
const RIGHTS_LABEL: Record<string, string> = { unreviewed: 'Not checked yet', owned: 'I own it', licensed: 'I have a licence', third_party: 'Belongs to someone else', rejected: 'Do not use' }

export function SourceLine({ f, page }: { f: any; page?: string }) {
  if (!f) return null
  const when = String(f.observedAt || '').slice(0, 10)
  const src = page || f.sourceUrl
  const label = f.method === 'manual' ? 'typed by you' : host(src) ? null : 'from your website'
  const pct = typeof f.confidence === 'number' ? ` · ${Math.round(f.confidence * 100)}% sure` : ''
  return (
    <span data-source className="text-[10px] text-white/40 break-words">
      {label ?? <>from <a href={src} target="_blank" rel="noopener noreferrer" className="underline">{host(src)}</a></>}{pct}{when ? ` · read ${when}` : ''}
    </span>
  )
}

/** A text box that keeps what is typed until it is valid: an error is shown under it and nothing is saved while it is wrong. */
export function CheckedDraft({ id, label, value, area, check, onCommit, placeholder }: { id: string; label: string; value: string; area?: boolean; check?: (v: string) => string; onCommit: (v: string) => string | void; placeholder?: string }) {
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState('')
  const shown = draft ?? value
  const commit = () => {
    if (draft === null) return
    if (draft === value) { setDraft(null); setError(''); return }
    const bad = (check ? check(draft) : '') || ''
    if (bad) { setError(bad); return }
    const back = onCommit(draft)
    if (typeof back === 'string' && back) { setError(back); return }
    setDraft(null); setError('')
  }
  const common = { id, value: shown, placeholder, 'aria-invalid': error ? true : undefined, 'aria-describedby': error ? `${id}-err` : undefined, className: ui.input, onChange: (e: any) => { setDraft(e.target.value); setError('') }, onBlur: commit }
  return (
    <label htmlFor={id} className="grid gap-1"><span className={ui.label}>{label}</span>
      {area ? <textarea rows={2} {...common} /> : <input {...common} />}
      {error ? <span id={`${id}-err`} role="alert" data-field-error className="text-[11px] text-red-400">{error}</span> : null}
    </label>
  )
}

function Thumb({ src }: { src: string }) {
  const [bad, setBad] = useState(false)
  if (!src || bad) return <span data-thumb-none className="h-14 w-20 shrink-0 rounded bg-black text-[9px] text-white/40 flex items-center justify-center text-center">{src ? 'Picture unavailable' : 'No picture published'}</span>
  return <img src={src} alt="" loading="lazy" onError={() => setBad(true)} className="h-14 w-20 shrink-0 rounded bg-black object-cover" />
}

const withItem = (profile: any, coll: string, id: string, patch: any) => ({ ...profile, [coll]: (profile[coll] || []).map((i: any) => (i.id === id ? { ...i, ...patch } : i)) })

// ---------------------------------------------------------------------------------------------------------------
// VP-007 videos

export function VideosReview({ profile, onChange }: { profile: any; onChange: (next: any) => void }) {
  const videos: any[] = profile?.videos || []
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const add = () => {
    const r = addVideoByUrl(profile, url)
    if (r.error) { setError(r.error); return }
    setUrl(''); setError(''); onChange(r.profile)
  }
  const toggle = (id: string, on: boolean) => onChange(on ? approveProfile(profile, [id]) : withItem(profile, 'videos', id, { approved: false }))
  return (
    <fieldset data-videos className={`${ui.panel} min-w-0`}>
      <legend className={`${ui.label} px-1`}>Videos on your website ({videos.length} of up to {PROFILE_LIMITS.videos})</legend>
      <p className="text-[11px] text-white/40 mb-2">Videos your website itself publishes. A video can be used on your page only when you approve it and say you own it or have a licence. Nothing is downloaded or copied: the page uses the original address.</p>
      {!videos.length ? <p className="text-[11px] text-white/40 mb-2">No videos were found on the website. Paste the address of one below, or leave it empty.</p> : null}
      <ul className="grid gap-3">
        {videos.map((v) => {
          const ready = !!v.approved && ['owned', 'licensed'].includes(v.rights) && !v.rejected
          const playable = !!videoPlayerSource(v)
          const name = v.title || host(v.url) || v.url
          return (
            <li key={v.id} data-video={v.id} data-kind={v.kind} data-usable={ready ? 'true' : 'false'} className="flex items-start gap-3 min-w-0 rounded-lg border border-white/10 p-2">
              <input type="checkbox" aria-label={`Use video: ${name}`} className="mt-2" checked={!!v.approved} disabled={!!v.rejected} onChange={(e) => toggle(v.id, e.target.checked)} />
              <div className="flex-1 min-w-0 grid gap-1.5">
                <div className="flex gap-2 items-start min-w-0">
                  <Thumb src={v.thumbnail} />
                  <div className="min-w-0 flex-1 grid gap-1">
                    <CheckedDraft id={`bp-${v.id}-title`} label="Video title" value={v.title || ''} placeholder="No title was published" onCommit={(t) => onChange(editVideo(profile, v.id, { title: t }))} />
                    <span data-video-meta className="text-[10px] text-white/50 break-words">
                      <span data-video-kind>{videoKindLabel(v)}</span> · <a href={v.url} target="_blank" rel="noopener noreferrer" className="underline break-all">{host(v.url) || v.url}</a>
                      {v.sourcePage ? <> · page: <a href={v.sourcePage} target="_blank" rel="noopener noreferrer" className="underline">{host(v.sourcePage)}{new URL(v.sourcePage).pathname.length > 1 ? new URL(v.sourcePage).pathname : ''}</a></> : null}
                    </span>
                    <SourceLine f={v.provenance} page={v.sourcePage} />
                  </div>
                </div>
                <label className="grid gap-1"><span className="sr-only">Rights for this video</span>
                  <select aria-label={`Rights for video: ${name}`} className={`${ui.input} min-w-0`} value={v.rights || 'unreviewed'} onChange={(e) => onChange(setVideoRights(profile, v.id, e.target.value))}>
                    {RIGHTS.map((r: string) => <option key={r} value={r}>{RIGHTS_LABEL[r] || r}</option>)}
                  </select>
                </label>
                <div data-video-status className={`text-[10px] ${ready ? 'text-emerald-300' : 'text-white/40'}`}>
                  {ready ? (playable ? 'Ready to use in your video player' : 'Ready to use as a link on your page') : v.approved ? 'Confirm you own it or have a licence to use it' : 'Not approved'}
                </div>
                {v.kind === 'embed' ? (playable
                  ? <p data-video-embed className="text-[10px] text-white/40">This is a {videoKindLabel(v)}. It plays inside your video player once a visitor presses play (no player or script from {PROVIDER_LABEL[v.provider] || 'the provider'} loads before that). If {PROVIDER_LABEL[v.provider] || 'the provider'} does not allow it here, visitors get a link to the video.</p>
                  : <p data-video-link-only className="text-[10px] text-white/40">This is a {videoKindLabel(v)} that cannot be shown inside the player (it needs an https address), so it is offered as a link instead.</p>) : null}
                <div><button type="button" className={ui.ghost} aria-label={`Remove video: ${name}`} onClick={() => onChange(removeItem(profile, 'videos', v.id))}><X size={12} /> Remove</button></div>
              </div>
            </li>
          )
        })}
      </ul>
      <div data-add-item="video" className="flex flex-wrap items-end gap-2 mt-2">
        <label className="grid gap-1 flex-1 min-w-[12rem]"><span className="text-[10px] text-white/40">Add a video by its address (https link to a video file, YouTube, Vimeo or Wistia)</span>
          <input className={ui.input} aria-label="Add a video by address" placeholder="https://" value={url} onChange={(e) => { setUrl(e.target.value); setError('') }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} />
        </label>
        <button type="button" className={ui.ghost} disabled={!url.trim()} onClick={add}><Plus size={12} /> Add video</button>
      </div>
      {error ? <div role="alert" data-add-error className="text-[11px] text-red-400 mt-1">{error}</div> : null}
    </fieldset>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// VP-008 offers

const STATUS_TEXT: Record<string, string> = {
  expired: 'Expired. It is kept here, but it will not be put on your page.',
  upcoming: 'Starts later than today. It stays out of your page until its start date, then shows by itself.',
  active: 'Running now, according to the dates published.',
  undated: 'No end date published. The page shows no countdown for it. Check the offer is still running.',
}
const dateError = (v: string) => (!v.trim() || /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) && Number.isFinite(Date.parse(v.trim())) ? '' : 'Enter the date as year-month-day, for example 2026-12-31')

export function OffersReview({ profile, onChange, now = Date.now() }: { profile: any; onChange: (next: any) => void; now?: number }) {
  const offers: any[] = profile?.offers || []
  const [name, setName] = useState('')
  const toggle = (id: string, on: boolean) => onChange(on ? approveProfile(profile, [id]) : withItem(profile, 'offers', id, { approved: false }))
  const save = (id: string, patch: any): string | void => { const r = editOffer(profile, id, patch); if (r.error) return r.error; onChange(r.profile) }
  const addOne = () => { if (name.trim()) { onChange(addManualItem(profile, 'offers', name)); setName('') } }
  return (
    <fieldset data-offers className={`${ui.panel} min-w-0`}>
      <legend className={`${ui.label} px-1`}>Offers and promotions ({offers.length} of up to {PROFILE_LIMITS.offers})</legend>
      <p className="text-[11px] text-white/40 mb-2">Offers your website publishes, with the terms and dates exactly as written there. Nothing is made up: a discount, price or date that was not published stays empty. An offer that has ended is flagged and is never put on your page.</p>
      {!offers.length ? <p className="text-[11px] text-white/40 mb-2">None were found on the website. Add yours below, or leave it empty.</p> : null}
      <ul className="grid gap-3">
        {offers.map((o) => {
          const st = offerStatus(o, now)
          return (
            <li key={o.id} data-offer={o.id} data-offer-status={st} data-usable={o.approved && st !== 'expired' ? 'true' : 'false'} data-live={o.approved && (st === 'active' || st === 'undated') ? 'true' : 'false'} className={`flex items-start gap-3 min-w-0 rounded-lg border p-2 ${st === 'expired' ? 'border-amber-400/40' : 'border-white/10'}`}>
              <input type="checkbox" aria-label={`Use ${o.name}`} className="mt-2" checked={!!o.approved} onChange={(e) => toggle(o.id, e.target.checked)} />
              <div className="flex-1 min-w-0 grid gap-1.5">
                <CheckedDraft id={`bp-${o.id}`} label="Offer title" value={o.name} onCommit={(v) => save(o.id, { name: v })} />
                <p data-offer-badge className="flex flex-wrap items-center gap-1.5 text-[10px]">
                  <span data-offer-state={st} className={`rounded px-1.5 py-0.5 font-bold ${st === 'expired' ? 'bg-amber-400/20 text-amber-300' : st === 'upcoming' ? 'bg-sky-400/20 text-sky-200' : st === 'undated' ? 'bg-white/10 text-white/60' : 'bg-emerald-400/20 text-emerald-200'}`}>{offerStatusLabel(o, now)}</span>
                  {o.duplicateCount > 1 ? <span data-duplicates className="rounded bg-white/10 px-1.5 py-0.5 text-white/60">{o.duplicateCount} copies of this offer were found and merged</span> : null}
                </p>
                <CheckedDraft id={`bp-${o.id}-terms`} label="Terms, as published" area value={o.terms || ''} placeholder="No terms were published" onCommit={(v) => save(o.id, { terms: v })} />
                <CheckedDraft id={`bp-${o.id}-desc`} label="Description, as published" area value={o.description || ''} placeholder="No description was published" onCommit={(v) => save(o.id, { description: v })} />
                <div className="flex flex-wrap gap-2">
                  <div className="w-36"><CheckedDraft id={`bp-${o.id}-discount`} label="Discount, as published" value={o.discount || ''} onCommit={(v) => save(o.id, { discount: v })} /></div>
                  <div className="w-36"><CheckedDraft id={`bp-${o.id}-from`} label="Valid from" value={o.startsAt || ''} placeholder="YYYY-MM-DD" check={dateError} onCommit={(v) => save(o.id, { startsAt: v })} /></div>
                  <div className="w-36"><CheckedDraft id={`bp-${o.id}-until`} label="Valid until" value={o.endsAt || ''} placeholder="YYYY-MM-DD" check={dateError} onCommit={(v) => save(o.id, { endsAt: v })} /></div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <div className="w-28"><CheckedDraft id={`bp-${o.id}-price`} label="Published price" value={o.price != null ? String(o.price) : ''} placeholder="none published" onCommit={(v) => save(o.id, { priceText: v })} /></div>
                  <div className="w-20"><CheckedDraft id={`bp-${o.id}-cur`} label="Currency" value={o.currency || ''} placeholder="USD" onCommit={(v) => save(o.id, { currency: v })} /></div>
                  <div className="w-24"><CheckedDraft id={`bp-${o.id}-pct`} label="Discount %" value={o.discountPercent != null ? String(o.discountPercent) : ''} placeholder="none" onCommit={(v) => save(o.id, { discountPercent: v })} /></div>
                  <div className="w-24"><CheckedDraft id={`bp-${o.id}-amt`} label="Discount amount" value={o.discountAmount || ''} placeholder="none" onCommit={(v) => save(o.id, { discountAmount: v })} /></div>
                </div>
                {o.promoCode || o.limited || o.availability ? <p className="text-[11px] text-white/50 break-words">{[o.promoCode ? `Code: ${o.promoCode}` : '', o.limited ? 'Its own words say it is limited' : '', o.availability ? `Availability as published: ${o.availability} (never shown as a shortage on your page)` : ''].filter(Boolean).join(' · ')}</p> : null}
                {o.image ? <img data-offer-image src={o.image} alt="" loading="lazy" className="h-14 w-20 rounded bg-black object-cover" /> : null}
                <div className="grid gap-1">
                  <CheckedDraft id={`bp-${o.id}-url`} label="Purchase or booking link of the offer (https)" value={o.url || ''} placeholder="none published" onCommit={(v) => { const r = editOffer(profile, o.id, { url: v }); if (r.error) return r.error; if (v.trim() && !r.profile.offers.find((x: any) => x.id === o.id)?.url) return 'Use a web address that starts with https://'; onChange(r.profile) }} />
                  {o.url ? <label data-link-approval className="flex items-start gap-2 text-[11px] text-white/70"><input type="checkbox" className="mt-0.5" checked={!!o.linkApproved} onChange={(e) => { const r = editOffer(profile, o.id, { linkApproved: e.target.checked }); onChange(r.profile) }} /><span>Use this link on the page (it never replaces your own booking or button links)</span></label> : null}
                </div>
                <p data-offer-validity className={`text-[11px] ${st === 'expired' ? 'text-amber-300' : 'text-white/50'}`}>
                  {st === 'expired' ? <strong data-expired>Expired{o.endsAt ? ` (ended ${o.endsAt})` : ''}. </strong> : null}
                  {st === 'expired' ? 'It is kept here, but it will not be put on your page.' : STATUS_TEXT[st]}
                  {o.validText && o.validText !== [o.startsAt, o.endsAt].filter(Boolean).join(' to ') ? ` Published as: ${o.validText}.` : ''}
                </p>
                <span className="text-[10px] text-white/40"><SourceLine f={o.provenance} />{o.url ? <> · <a href={o.url} target="_blank" rel="noopener noreferrer" className="underline">its page</a></> : null}</span>
                <div><button type="button" className={ui.ghost} aria-label={`Remove offer: ${o.name}`} onClick={() => onChange(removeItem(profile, 'offers', o.id))}><X size={12} /> Remove</button></div>
              </div>
            </li>
          )
        })}
      </ul>
      <div data-add-item="offer" className="flex flex-wrap items-end gap-2 mt-2">
        <label className="grid gap-1 flex-1 min-w-[10rem]"><span className="text-[10px] text-white/40">Add an offer (then fill in its terms and dates)</span>
          <input className={ui.input} aria-label="Add an offer" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addOne() } }} />
        </label>
        <button type="button" className={ui.ghost} disabled={!name.trim()} onClick={addOne}><Plus size={12} /> Add offer</button>
      </div>
    </fieldset>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// VP-009 contact details

const MAIN_FIELDS: { key: string; label: string }[] = [{ key: 'phone', label: 'Phone' }, { key: 'email', label: 'Email' }, { key: 'address', label: 'Address' }, { key: 'hours', label: 'Opening hours' }]

const faqKey = (v: string) => String(v || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/**
 * VP-020 questions and answers found on the website (or typed in): the question and the answer exactly as published, the page they came from, edit / approve / remove / add.
 * Nothing is shortened or reworded for the owner; a repeated question is flagged; only approved ones can reach a page.
 */
export function FaqsReview({ profile, onChange }: { profile: any; onChange: (next: any) => void }) {
  const faqs: any[] = profile?.faqs || []
  const [q, setQ] = useState('')
  const [a, setA] = useState('')
  const [error, setError] = useState('')
  const toggle = (id: string, on: boolean) => onChange(on ? approveProfile(profile, [id]) : withItem(profile, 'faqs', id, { approved: false }))
  const save = (id: string, patch: any): string | void => { const r = editFaq(profile, id, patch); if (r.error) return r.error; onChange(r.profile) }
  const firstOf = new Map<string, string>()
  faqs.forEach((f) => { const k = faqKey(f.q); if (k && !firstOf.has(k)) firstOf.set(k, f.id) })
  const add = () => { const r = addFaq(profile, q, a); if (r.error) { setError(r.error); return } onChange(r.profile); setQ(''); setA(''); setError('') }
  return (
    <fieldset data-faqs className={`${ui.panel} min-w-0`}>
      <legend className={`${ui.label} px-1`}>Questions and answers ({faqs.length} of up to {PROFILE_LIMITS.faqs})</legend>
      <p className="text-[11px] text-white/40 mb-2">Questions your website answers, word for word. Only the ones you approve can appear on your page. We never shorten or reword an answer for you.</p>
      {!faqs.length ? <p className="text-[11px] text-white/40 mb-2">None were found on the website. Add yours below, or leave it empty.</p> : null}
      <ul className="grid gap-3">
        {faqs.map((f) => {
          const dupOf = firstOf.get(faqKey(f.q))
          return (
            <li key={f.id} data-faq={f.id} data-usable={f.approved ? 'true' : 'false'} className="flex items-start gap-3 min-w-0 rounded-lg border border-white/10 p-2">
              <input type="checkbox" aria-label={`Use the question: ${f.q}`} className="mt-2" checked={!!f.approved} onChange={(e) => toggle(f.id, e.target.checked)} />
              <div className="flex-1 min-w-0 grid gap-1.5">
                <CheckedDraft id={`bp-${f.id}-q`} label="Question" value={f.q} onCommit={(v) => save(f.id, { q: v })} />
                <CheckedDraft id={`bp-${f.id}-a`} label="Answer" area value={f.a} onCommit={(v) => save(f.id, { a: v })} />
                {dupOf && dupOf !== f.id ? <span data-faq-duplicate className="text-[11px] text-amber-300">This looks like a repeat of an earlier question. Only the first is used on a page.</span> : null}
                <span className="text-[10px] text-white/40 break-words"><SourceLine f={f.provenance} />{f.provenance?.sourceUrl ? <> · <a href={f.provenance.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">its page</a></> : null}</span>
                <div><button type="button" className={ui.ghost} aria-label={`Remove the question: ${f.q}`} onClick={() => onChange(removeItem(profile, 'faqs', f.id))}><X size={12} /> Remove</button></div>
              </div>
            </li>
          )
        })}
      </ul>
      <div data-add-item="faq" className="grid gap-2 mt-2">
        <label className="grid gap-1"><span className="text-[10px] text-white/40">Add a question</span><input className={ui.input} aria-label="Add a question" maxLength={200} value={q} onChange={(e) => { setQ(e.target.value); setError('') }} /></label>
        <label className="grid gap-1"><span className="text-[10px] text-white/40">Its answer</span><textarea className={ui.input} rows={2} aria-label="Answer to the new question" maxLength={600} value={a} onChange={(e) => { setA(e.target.value); setError('') }} /></label>
        {error ? <span role="alert" data-field-error className="text-[11px] text-red-400">{error}</span> : null}
        <div><button type="button" className={ui.ghost} disabled={!q.trim() || !a.trim() || faqs.length >= PROFILE_LIMITS.faqs} onClick={add}><Plus size={12} /> Add question</button></div>
      </div>
    </fieldset>
  )
}

function OwnAddressConfirm({ checked, onChange, id }: { checked: boolean; onChange: (on: boolean) => void; id: string }) {
  return (
    <label data-own-confirm={id} className="flex items-start gap-2 text-[11px] text-amber-200/90">
      <ShieldAlert size={12} className="mt-0.5 shrink-0" aria-hidden />
      <input type="checkbox" className="mt-0.5" aria-label="This email address is my business's own, not a private person's" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>This looks like a private person&apos;s address (for example a free-mail account or a personal name). Tick only if it is your business&apos;s own address.</span>
    </label>
  )
}

export function ContactsReview({ profile, onChange }: { profile: any; onChange: (next: any) => void }) {
  const contacts: any[] = profile?.contacts || []
  const approvedText = new Set<string>(profile?.approvedFields || [])
  const confirmed = new Set<string>(profile?.ownConfirmed || [])
  const [kind, setKind] = useState('phone')
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const add = () => {
    const r = addContact(profile, kind, value)
    if (r.error) { setError(r.error); return }
    setValue(''); setError(''); onChange(r.profile)
  }
  const toggleField = (path: string, on: boolean) => onChange(on ? approveProfile(profile, [path]) : { ...profile, approvedFields: (profile.approvedFields || []).filter((f: string) => f !== path) })
  const toggleContact = (id: string, on: boolean) => onChange(on ? approveProfile(profile, [id]) : withItem(profile, 'contacts', id, { approved: false }))
  const emailPersonal = personalBusinessEmail(profile)
  return (
    <fieldset data-contacts className={`${ui.panel} grid gap-3 min-w-0`}>
      <legend className={`${ui.label} px-1`}>Contact details</legend>
      <div role="note" data-contact-warning className="flex gap-2 text-[11px] text-amber-200/90">
        <ShieldAlert size={13} className="mt-0.5 shrink-0" aria-hidden />
        <span>Use only your business&apos;s own published contact details. Do not add the private phone numbers or email addresses of customers, staff or other people. A contact detail appears on your page only after you approve it.</span>
      </div>
      <div role="note" data-sender-note className="flex gap-2 text-[11px] text-sky-200/90">
        <ShieldAlert size={13} className="mt-0.5 shrink-0" aria-hidden />
        <span>These are the business&apos;s details, found on its website. They never replace your own booking link, button links, form destination or your own phone and email on the page: those stay exactly as you set them.</span>
      </div>
      {MAIN_FIELDS.map((f) => {
        const fact = profile.business?.[f.key]
        const path = `business.${f.key}`
        const shown = f.key === 'phone' && fact?.value ? validatePhone(fact.value, { country: profileCountry(profile) }) : null
        return (
          <div key={f.key} className="flex items-start gap-3">
            <input type="checkbox" aria-label={`Use ${f.label.toLowerCase()}`} disabled={!fact} checked={approvedText.has(path) && !!fact && !(f.key === 'email' && emailPersonal && !confirmed.has('business.email'))} onChange={(e) => toggleField(path, e.target.checked)} className="mt-7" />
            <div className="flex-1 min-w-0 grid gap-1">
              <CheckedDraft id={`bp-field-${f.key}`} label={f.label} value={fact?.value ?? ''} 
                check={f.key === 'phone' || f.key === 'email' ? (v) => validateBusinessField(f.key, v).error : undefined}
                onCommit={(v) => { const next = editBusinessField(profile, f.key, v); if (next !== profile) onChange(next) }} />
              {shown?.ok && shown.display !== fact.value ? <span data-phone-display className="text-[10px] text-white/50">Shown as: {shown.display}</span> : null}
              {f.key === 'email' && fact && emailPersonal ? <OwnAddressConfirm id="business.email" checked={confirmed.has('business.email')} onChange={(on) => onChange(confirmOwnAddress(profile, 'business.email', on))} /> : null}
              <SourceLine f={fact} />
            </div>
          </div>
        )
      })}
      <div>
        <div className="text-[11px] font-bold text-white/60 mb-1">More contact details ({contacts.length})</div>
        {!contacts.length ? <p className="text-[11px] text-white/40 mb-1">No other phone numbers, emails, contact pages or forms were found. Add yours below, or leave it empty.</p> : null}
        <ul className="grid gap-2">
          {contacts.map((c) => {
            const blocked = needsOwnConfirmation(profile, c)
            return (
              <li key={c.id} data-contact={c.id} data-kind={c.kind} data-usable={c.approved && !blocked ? 'true' : 'false'} className="flex items-start gap-3 min-w-0 rounded-lg border border-white/10 p-2">
                <input type="checkbox" aria-label={`Use ${CONTACT_KIND_LABEL[c.kind] || 'contact'}: ${contactDisplay(c)}`} className="mt-7" checked={!!c.approved && !blocked} disabled={blocked} onChange={(e) => toggleContact(c.id, e.target.checked)} />
                <div className="flex-1 min-w-0 grid gap-1">
                  <CheckedDraft id={`bp-${c.id}`} label={CONTACT_KIND_LABEL[c.kind] || 'Contact detail'} value={c.value}
                    check={(v) => { const r = editContact(profile, c.id, { value: v }); return r.error || '' }}
                    onCommit={(v) => { const r = editContact(profile, c.id, { value: v }); if (r.error) return r.error; onChange(r.profile) }} />
                  {c.kind === 'phone' && contactDisplay(c) !== c.value ? <span data-phone-display className="text-[10px] text-white/50">Shown as: {contactDisplay(c)}{c.e164 ? ` · dialled as ${c.e164}` : ''}</span> : null}
                  {c.warning ? <span data-phone-warning className="text-[10px] text-amber-300">{c.warning}</span> : null}
                  {c.locationName ? <span data-contact-location className="text-[10px] text-white/50">Belongs to the branch: {c.locationName}</span> : null}
                  {c.contactType ? <span className="text-[10px] text-white/50">Published as: {c.contactType}</span> : null}
                  {c.label ? <span className="text-[10px] text-white/50 break-words">Link text on the website: {c.label}</span> : null}
                  {c.personal ? <OwnAddressConfirm id={c.id} checked={confirmed.has(c.id)} onChange={(on) => onChange(confirmOwnAddress(profile, c.id, on))} /> : null}
                  <SourceLine f={c.provenance} />
                  <div><button type="button" className={ui.ghost} aria-label={`Remove ${CONTACT_KIND_LABEL[c.kind] || 'contact'}: ${contactDisplay(c)}`} onClick={() => onChange(removeItem(profile, 'contacts', c.id))}><X size={12} /> Remove</button></div>
                </div>
              </li>
            )
          })}
        </ul>
      </div>
      <div data-add-item="contact" className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1"><span className="text-[10px] text-white/40">Kind</span>
          <select aria-label="Kind of contact detail" className={ui.input} value={kind} onChange={(e) => { setKind(e.target.value); setError('') }}>
            {CONTACT_KINDS.map((k: string) => <option key={k} value={k}>{CONTACT_KIND_LABEL[k]}</option>)}
          </select>
        </label>
        <label className="grid gap-1 flex-1 min-w-[10rem]"><span className="text-[10px] text-white/40">Add a contact detail of your business</span>
          <input className={ui.input} aria-label="Contact detail" value={value} onChange={(e) => { setValue(e.target.value); setError('') }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} />
        </label>
        <button type="button" className={ui.ghost} disabled={!value.trim()} onClick={add}><Plus size={12} /> Add detail</button>
      </div>
      {error ? <div role="alert" data-add-error className="text-[11px] text-red-400">{error}</div> : null}
    </fieldset>
  )
}

