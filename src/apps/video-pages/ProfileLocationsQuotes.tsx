'use client'

// Task 04 review sections: VP-010 locations and VP-011 customer testimonials. Every record shows where and when it was read, can be
// edited, approved, rejected, removed or added, and nothing is ticked for the owner. A branch reaches a page only when approved; a quote
// only when approved AND the owner confirmed permission (and, for a review-platform quote, the platform's and reviewer's permission).
import { useState } from 'react'
import { X, Plus, ShieldAlert } from 'lucide-react'
import { approveProfile, removeItem, setTestimonialPermission, PROFILE_LIMITS } from '@/src/lib/landingPages/enhance/businessProfile.js'
import { editLocation, addLocation, mergeLocations, duplicateGroups, describeHours, openNow, choosePrimary } from '@/src/lib/landingPages/enhance/locations.js'
import {
  editTestimonial, addTestimonial, setPlatformPermission, testimonialFlags, FLAG_TEXT, PLATFORM_LABEL, isUsable, needsPlatformPermission, ratingText, aggregateProblem, aggregateShowable,
} from '@/src/lib/landingPages/enhance/testimonials.js'
import { ui } from './ui'
import { CheckedDraft, SourceLine } from './ProfileFactsReview'

const withItem = (profile: any, coll: string, id: string, patch: any) => ({ ...profile, [coll]: (profile[coll] || []).map((i: any) => (i.id === id ? { ...i, ...patch } : i)) })

// ---------------------------------------------------------------------------------------------------------------
// VP-010 locations

const LOC_FIELDS: { key: string; label: string; area?: boolean; hint?: string }[] = [
  { key: 'address', label: 'Address' }, { key: 'phone', label: 'Phone' }, { key: 'email', label: 'Email' },
  { key: 'hours', label: 'Opening hours', hint: 'Type them as the business shows them, for example Mon-Fri 09:00-17:00; Sat 10:00-14:00.' },
  { key: 'mapUrl', label: 'Map or directions link' }, { key: 'pageUrl', label: 'Branch page' }, { key: 'timezone', label: 'Time zone (only if you know it, for example America/Chicago)' },
]

export function LocationsReview({ profile, onChange, prefer }: { profile: any; onChange: (next: any) => void; prefer?: { locationId?: string; branch?: string; city?: string } }) {
  const locations: any[] = profile?.locations || []
  const dupes = duplicateGroups(locations) as string[][]
  const dupeOf = (id: string) => dupes.find((g) => g.includes(id))
  const primary = (choosePrimary(locations.filter((l) => l.approved), prefer || { locationId: profile?.locationId }) as any).primary
  const empty = { name: '', address: '', phone: '', email: '', hours: '' }
  const [draft, setDraft] = useState(empty)
  const [error, setError] = useState('')
  const toggle = (id: string, on: boolean) => onChange(on ? approveProfile(profile, [id]) : withItem(profile, 'locations', id, { approved: false }))
  const add = () => {
    const r = addLocation(profile, draft)
    if (r.error) { setError(r.error); return }
    setDraft(empty); setError(''); onChange(r.profile)
  }
  return (
    <fieldset data-locations className={`${ui.panel} grid gap-3 min-w-0`}>
      <legend className={`${ui.label} px-1`}>Branches and locations ({locations.length} of up to {PROFILE_LIMITS.locations})</legend>
      <p className="text-[11px] text-white/40">Each branch is shown on your page only after you approve it. Missing details stay empty. When your page is for one city or branch, that approved branch comes first.</p>
      {!locations.length ? <p data-locations-empty className="text-[11px] text-white/40">None were found on the website. Add yours below, or leave it empty.</p> : null}
      <ul className="grid gap-3">
        {locations.map((l) => {
          const structured = l.hoursStructured ? describeHours(l.hoursStructured) : ''
          const now = openNow(l) as { known: boolean; open?: boolean }
          const group = dupeOf(l.id)
          const other = group ? locations.find((x) => x.id === group.find((i) => i !== l.id)) : null
          return (
            <li key={l.id} data-location={l.id} data-usable={l.approved ? 'true' : 'false'} data-primary={primary?.id === l.id ? 'true' : undefined} className="flex items-start gap-3 min-w-0 rounded-lg border border-white/10 p-2">
              <input type="checkbox" aria-label={`Use ${l.name}`} className="mt-2" checked={!!l.approved} onChange={(e) => toggle(l.id, e.target.checked)} />
              <div className="flex-1 min-w-0 grid gap-1.5">
                <CheckedDraft id={`bp-${l.id}-name`} label="Branch name" value={l.name} onCommit={(v) => { const r = editLocation(profile, l.id, { name: v }); if (r.error) return r.error; onChange(r.profile) }} />
                {LOC_FIELDS.map((f) => (
                  <div key={f.key}>
                    <CheckedDraft id={`bp-${l.id}-${f.key}`} label={f.label} value={String(l[f.key] ?? '')}
                      check={(v) => editLocation(profile, l.id, { [f.key]: v }).error || ''}
                      onCommit={(v) => { const r = editLocation(profile, l.id, { [f.key]: v }); if (r.error) return r.error; onChange(r.profile) }} />
                    {!l[f.key] ? <span data-loc-empty={f.key} className="text-[10px] text-white/40">Not published. Left empty.</span> : null}
                  </div>
                ))}
                {l.hours ? (structured
                  ? <span data-hours-structured className="text-[10px] text-emerald-300/80">Understood as: {structured}</span>
                  : <span data-hours-published className="text-[10px] text-white/50">Shown exactly as published: &ldquo;{l.hours}&rdquo;. It is not clear enough to read as days and times.</span>) : null}
                {now.known ? <span data-open-now={now.open ? 'open' : 'closed'} className="text-[10px] text-white/60">Right now (their time zone): {now.open ? 'open' : 'closed'}</span>
                  : l.hoursStructured ? <span data-open-now="unknown" className="text-[10px] text-white/40">Open now is not shown: no time zone was published.</span> : null}
                {l.geo ? <span className="text-[10px] text-white/40">Map position published: {l.geo.lat}, {l.geo.lng}</span> : null}
                {primary?.id === l.id ? <span data-primary-note className="text-[11px] font-bold text-primary">This is the branch your page is about. It is shown first.</span> : null}
                {group && other ? (
                  <div data-duplicate className="flex flex-wrap items-center gap-2 text-[11px] text-amber-200/90">
                    <ShieldAlert size={12} aria-hidden /> <span>Same address as &ldquo;{other.name}&rdquo;.</span>
                    <button type="button" className={ui.ghost} aria-label={`Merge ${l.name} into ${other.name}`} onClick={() => onChange(mergeLocations(profile, other.id, l.id))}>Merge into it</button>
                  </div>
                ) : null}
                <span className="text-[10px] text-white/40 break-words"><SourceLine f={l.provenance} page={l.sourceUrl || l.provenance?.sourceUrl} /></span>
                <div><button type="button" className={ui.ghost} aria-label={`Remove ${l.name}`} onClick={() => onChange(removeItem(profile, 'locations', l.id))}><X size={12} /> Remove</button></div>
              </div>
            </li>
          )
        })}
      </ul>
      <div data-add-item="branch" className="grid gap-2 sm:grid-cols-2">
        {([['name', 'Branch name'], ['address', 'Address'], ['phone', 'Phone'], ['email', 'Email']] as const).map(([k, label]) => (
          <label key={k} className="grid gap-1"><span className="text-[10px] text-white/40">Add a branch: {label.toLowerCase()}</span>
            <input className={ui.input} aria-label={`New branch ${label.toLowerCase()}`} value={(draft as any)[k]} onChange={(e) => { setDraft({ ...draft, [k]: e.target.value }); setError('') }} /></label>
        ))}
        <label className="grid gap-1 sm:col-span-2"><span className="text-[10px] text-white/40">Opening hours (as the business shows them)</span>
          <input className={ui.input} aria-label="New branch opening hours" value={draft.hours} onChange={(e) => setDraft({ ...draft, hours: e.target.value })} /></label>
        <div><button type="button" className={ui.ghost} disabled={!draft.name.trim() && !draft.address.trim()} onClick={add}><Plus size={12} /> Add branch</button></div>
      </div>
      {error ? <div role="alert" data-add-error className="text-[11px] text-red-400">{error}</div> : null}
    </fieldset>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// VP-011 testimonials and published ratings

export function TestimonialsReview({ profile, onChange, as: Wrap = 'fieldset' }: { profile: any; onChange: (next: any) => void; as?: 'div' | 'fieldset' }) {
  const quotes: any[] = profile?.testimonials || []
  const ratings: any[] = (profile?.ratings || []).filter((r: any) => r.kind === 'aggregate' || r.reviewCount || r.ratingCount)
  const [draft, setDraft] = useState({ quote: '', by: '', authorRole: '', authorCompany: '' })
  const [error, setError] = useState('')
  const use = (id: string, on: boolean) => onChange(on ? approveProfile(profile, [id]) : withItem(profile, 'testimonials', id, { approved: false }))
  const add = () => {
    const r = addTestimonial(profile, draft)
    if (r.error) { setError(r.error); return }
    setDraft({ quote: '', by: '', authorRole: '', authorCompany: '' }); setError(''); onChange(r.profile)
  }
  const toggleRating = (id: string, on: boolean) => onChange(on ? approveProfile(profile, [id]) : withItem(profile, 'ratings', id, { approved: false }))
  const inner = (
    <>
      {Wrap === 'fieldset' ? <legend className={`${ui.label} px-1`}>Customer quotes ({quotes.length} of up to {PROFILE_LIMITS.testimonials})</legend> : <div className={ui.label} id="bp-quotes">Customer quotes from your website</div>}
      <p className="text-[11px] text-white/40 mb-2">A quote is shown only when you approve it AND confirm you have the right to reuse it. Quotes are copied word for word: you can shorten one, not rewrite it.</p>
      {!quotes.length ? <p data-quotes-empty className="text-[11px] text-white/40 mb-2">None were found on the website. Add one you were given, or leave it empty.</p> : null}
      <ul className="grid gap-3">
        {quotes.map((t) => {
          const flags: string[] = testimonialFlags(t)
          const third = needsPlatformPermission(t)
          const usable = isUsable(t)
          return (
            <li key={t.id} data-testimonial={t.id} data-usable={usable ? 'true' : 'false'} data-flags={flags.join(' ') || undefined} className="grid gap-1.5 min-w-0 rounded-lg border border-white/10 p-2">
              <CheckedDraft id={`bp-${t.id}-quote`} label="Quote (you can shorten it, not rewrite it)" area value={t.quote}
                check={(v) => editTestimonial(profile, t.id, { quote: v }).error || ''}
                onCommit={(v) => { const r = editTestimonial(profile, t.id, { quote: v }); if (r.error) return r.error; onChange(r.profile) }} />
              {t.edited ? <span data-edited className="text-[10px] text-amber-200/90">Shortened by you. <button type="button" className="underline" onClick={() => { const r = editTestimonial(profile, t.id, { quote: t.originalQuote }); onChange(r.profile) }}>Restore the full quote</button></span> : null}
              <div className="grid gap-2 sm:grid-cols-3">
                <CheckedDraft id={`bp-${t.id}-by`} label="Who said it" value={t.by || ''} onCommit={(v) => { onChange(editTestimonial(profile, t.id, { by: v }).profile) }} />
                <CheckedDraft id={`bp-${t.id}-role`} label="Role" value={t.authorRole || ''} onCommit={(v) => { onChange(editTestimonial(profile, t.id, { authorRole: v }).profile) }} />
                <CheckedDraft id={`bp-${t.id}-company`} label="Company" value={t.authorCompany || ''} onCommit={(v) => { onChange(editTestimonial(profile, t.id, { authorCompany: v }).profile) }} />
              </div>
              <div className="flex flex-wrap gap-x-3 text-[10px] text-white/50">
                {t.rating ? <span data-quote-rating>Rating as published: {ratingText(t.rating)}</span> : <span data-quote-no-rating>No rating was published.</span>}
                {t.date ? <span>Dated {t.date}</span> : null}
                {t.platform ? <span>From {PLATFORM_LABEL[t.platform] || t.platform}</span> : null}
              </div>
              {flags.filter((f) => f !== 'edited').map((f) => <span key={f} data-flag={f} className="flex items-start gap-1 text-[11px] text-amber-200/90"><ShieldAlert size={12} className="mt-0.5 shrink-0" aria-hidden />{FLAG_TEXT[f]}</span>)}
              {t.authorImage ? (
                <label className="flex items-start gap-2 text-xs text-white/70"><input type="checkbox" className="mt-0.5" aria-label="Show the author's photo" checked={!!t.useAuthorImage} onChange={(e) => onChange(editTestimonial(profile, t.id, { useAuthorImage: e.target.checked }).profile)} /><span>Show the author&apos;s published photo (only if you have their permission)</span></label>
              ) : null}
              <SourceLine f={t.provenance} />
              <label className="flex items-start gap-2 text-xs text-white/70"><input type="checkbox" className="mt-0.5" aria-label="I have permission to show this quote" checked={t.permission === 'granted'} onChange={(e) => onChange(setTestimonialPermission(profile, t.id, e.target.checked))} /><span>I own this quote or have the customer&apos;s permission to reuse it</span></label>
              {third ? <label className="flex items-start gap-2 text-xs text-white/70"><input type="checkbox" className="mt-0.5" aria-label="I have the platform's and the reviewer's permission" checked={t.platformPermission === 'granted'} onChange={(e) => onChange(setPlatformPermission(profile, t.id, e.target.checked))} /><span>I have the review platform&apos;s terms and the reviewer&apos;s permission to reuse it</span></label> : null}
              <label className="flex items-start gap-2 text-xs text-white/70"><input type="checkbox" className="mt-0.5" aria-label="Use this quote" disabled={t.permission !== 'granted' || (third && t.platformPermission !== 'granted')} checked={usable} onChange={(e) => use(t.id, e.target.checked)} /><span>{t.permission === 'granted' && (!third || t.platformPermission === 'granted') ? 'Use this quote' : 'Use this quote (needs permission first)'}</span></label>
              <div><button type="button" className={ui.ghost} aria-label={`Remove quote: ${String(t.quote).slice(0, 30)}`} onClick={() => onChange(removeItem(profile, 'testimonials', t.id))}><X size={12} /> Remove</button></div>
            </li>
          )
        })}
      </ul>
      {ratings.length ? (
        <div data-aggregate-ratings className="grid gap-2 mt-3">
          <div className="text-[11px] font-bold text-white/60">Ratings the website publishes</div>
          {ratings.map((r) => {
            const ok = aggregateShowable(r)
            return (
              <label key={r.id} data-aggregate={r.id} data-showable={ok ? 'true' : 'false'} className="flex items-start gap-2 text-xs text-white/70">
                <input type="checkbox" className="mt-0.5" aria-label={`Show rating: ${r.label}`} disabled={!ok} checked={!!r.approved && ok} onChange={(e) => toggleRating(r.id, e.target.checked)} />
                <span className="grid gap-0.5"><span>{r.label}{r.sourceName ? ` via ${r.sourceName}` : ''}</span>
                  {ok ? <span className="text-[10px] text-white/40">Shown exactly as published, never added to other ratings.</span> : <span data-aggregate-problem className="text-[10px] text-amber-300">{aggregateProblem(r)}</span>}</span>
              </label>
            )
          })}
        </div>
      ) : null}
      <div data-add-item="quote" className="grid gap-2 sm:grid-cols-3 mt-3">
        <label className="grid gap-1 sm:col-span-3"><span className="text-[10px] text-white/40">Add a quote you were given (word for word)</span>
          <textarea rows={2} className={ui.input} aria-label="New quote" value={draft.quote} onChange={(e) => { setDraft({ ...draft, quote: e.target.value }); setError('') }} /></label>
        {([['by', 'Who said it'], ['authorRole', 'Role'], ['authorCompany', 'Company']] as const).map(([k, label]) => (
          <label key={k} className="grid gap-1"><span className="text-[10px] text-white/40">{label}</span>
            <input className={ui.input} aria-label={`New quote: ${label.toLowerCase()}`} value={(draft as any)[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} /></label>
        ))}
        <div><button type="button" className={ui.ghost} disabled={!draft.quote.trim()} onClick={add}><Plus size={12} /> Add quote</button></div>
      </div>
      {error ? <div role="alert" data-add-error className="text-[11px] text-red-400 mt-1">{error}</div> : null}
    </>
  )
  return Wrap === 'fieldset' ? <fieldset data-quotes className={`${ui.panel} min-w-0`}>{inner}</fieldset> : <div data-quotes role="group" aria-labelledby="bp-quotes" className={`${ui.panel} min-w-0`}>{inner}</div>
}
