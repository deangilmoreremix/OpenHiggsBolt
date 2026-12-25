'use client'
/**
 * Task 06 / 07 panels (VP-016 descriptions, VP-017 product sections, VP-018 service sections, VP-019 galleries, VP-020 question sections, VP-021 offer sections). Nothing here saves or publishes anything.
 *   CatalogPicker       which approved products / services / pictures / questions / offers go on the page: pick, order, "show N of M", pin one first for the prospect
 *   DescriptionPanel    description candidates for the page's text boxes and its search / sharing fields: edit, review, apply, undo
 *   RefreshFromProfile  "Refresh from approved profile": re-applies only the sections that are still exactly as they were filled
 *   SectionsPanel       the three together, for the editor (the picker modal and the page editor both mount it)
 */
import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, RefreshCw, Undo2 } from 'lucide-react'
import { CATALOG_CAPS } from '@/src/lib/landingPages/enhance/catalogItems.js'
import * as sections from '@/src/lib/landingPages/enhance/catalogSections.js'
import * as featuredLib from '@/src/lib/landingPages/enhance/featuredItem.js'
import * as texts from '@/src/lib/landingPages/enhance/pageDescriptions.js'
import { ui } from './ui'
import VpTip from './VpTip'

export type CatalogSel = { protect?: 'yes' | 'no'; ids?: string[]; pin?: string | string[] | false; limit?: number; layout?: 'cards' | 'grid' | 'carousel' | 'masonry' }
export type CatalogSelections = Record<string, CatalogSel>
export type Doc = { puck: any; publish?: any }
type Change = any
// The lib modules are plain JavaScript whose option objects are inferred narrowly; the panels pass the documented options.
const { applyCatalog, catalogOverview, refreshFromProfile, undoChanges } = sections as any
const { applyFeatured, applyFeaturedVideo, featuredCandidates, sanitizeFeatured } = featuredLib as any
const { applyDescription, descriptionCandidates, planDescription, undoDescription } = texts as any

const STATE_TEXT: Record<string, string> = {
  none: 'Nothing approved yet.',
  new: 'A new section will be added to the page.',
  auto: 'Filled from your approved details; it can be refreshed.',
  edited: 'You changed this section by hand. It is left alone unless you confirm.',
  unmarked: 'The design already has text here. You will be asked before it is replaced.',
}

/** Pick, order and limit the approved items of each kind. Controlled: the parent keeps the selections. */
export function CatalogPicker({ overview, onChange, onApply, disabled }: {
  overview: any[]
  onChange: (kind: string, sel: CatalogSel) => void
  /** Only in the editor: write the kind into the page (the picker modal writes everything when the page is created). */
  onApply?: (kind: string) => void
  disabled?: boolean
}) {
  const kinds = overview.filter((o) => o.total > 0)
  if (!kinds.length) return null
  return (
    <div data-catalog-picker className="grid gap-3">
      {kinds.map((o) => {
        const sel: CatalogSel = o.selection || {}
        const shown: any[] = o.shownIds.map((id: string) => o.items.find((i: any) => i.id === id)).filter(Boolean)
        const rest: any[] = o.items.filter((i: any) => !o.shownIds.includes(i.id))
        const rows = [...shown, ...rest]
        const set = (patch: Partial<CatalogSel>) => onChange(o.kind, { ...sel, ...patch })
        const ids = () => (Array.isArray(sel.ids) ? sel.ids.slice() : o.shownIds.slice())
        const toggle = (id: string, on: boolean) => { const cur = ids().filter((x: string) => x !== id); set({ ids: on ? [...cur, id] : cur }) }
        const move = (id: string, d: number) => { const cur = ids(); const i = cur.indexOf(id); const j = i + d; if (i < 0 || j < 0 || j >= cur.length) return; [cur[i], cur[j]] = [cur[j], cur[i]]; set({ ids: cur }) }
        const pin = Array.isArray(sel.pin) ? sel.pin.join(' ') : typeof sel.pin === 'string' ? sel.pin : ''
        return (
          <fieldset key={o.kind} data-catalog-kind={o.kind} className={`${ui.panel} grid gap-2 min-w-0 grid-cols-[minmax(0,1fr)] [&>*]:min-w-0`}>
            <legend className="px-1 text-xs font-bold text-white">{o.label}</legend>
            <p data-catalog-count className="text-[11px] text-white/60">Showing {o.shownIds.length} of {o.total}. {STATE_TEXT[o.state] || ''}</p>
            {o.kind === 'contact' ? (
              <div className="grid gap-1">
                {o.senderNote ? <p data-contact-sender-note className="text-[11px] text-sky-200">{o.senderNote}</p> : null}
                <label className="flex items-center gap-2 text-[11px] text-white/70"><input type="checkbox" data-contact-protect checked={(sel.protect ?? (o.protect ? 'yes' : 'no')) === 'yes'} disabled={disabled} onChange={(e) => set({ protect: e.target.checked ? 'yes' : 'no' })} /> Hide the email address until a visitor clicks &quot;Show email&quot; (a little protection from scrapers; the address is still public once shown)</label>
              </div>
            ) : null}
            {o.note ? <p data-catalog-note className="text-[11px] text-amber-200">{o.note}</p> : null}
            {o.target?.type === 'FeaturesCard' ? <p data-catalog-featurelist className="text-[11px] text-white/50">This design shows them in its own feature list: the name, the price and a short text, with no pictures or links. Choose the cards layout below to show pictures and approved links.</p> : null}
            <ul className="grid gap-1 grid-cols-[minmax(0,1fr)] min-w-0">
              {rows.map((it: any) => {
                const on = o.shownIds.includes(it.id)
                const pos = o.shownIds.indexOf(it.id)
                return (
                  <li key={it.id} data-catalog-item={it.id} className="flex flex-wrap items-center gap-2 text-xs text-white/80">
                    <label className="flex items-center gap-2 min-w-0 flex-1">
                      <input type="checkbox" aria-label={`Show ${it.name}`} checked={on} disabled={disabled} onChange={(e) => toggle(it.id, e.target.checked)} />
                      {it.thumb ? <img src={it.thumb} alt="" loading="lazy" className="h-8 w-8 shrink-0 rounded bg-black object-cover" onError={(e) => { e.currentTarget.style.display = 'none' }} /> : null}
                      <span className="truncate">{it.name}</span>
                      {it.pinned ? <span className={ui.chip}>first for this prospect</span> : null}
                    </label>
                    <span className="text-[10px] text-white/40">{[it.price, o.kind === 'faqs' || o.kind === 'contact' ? '' : it.hasPicture ? 'picture' : 'no picture', it.hasDescription ? '' : o.kind === 'gallery' ? 'no description (the business name is used)' : 'no description'].filter(Boolean).join(' · ')}</span>
                    {on ? (
                      <span className="flex gap-1">
                        <button type="button" aria-label={`Move ${it.name} up`} data-catalog-up className={ui.ghost} disabled={disabled || pos <= 0} onClick={() => move(it.id, -1)}><ArrowUp size={12} /></button>
                        <button type="button" aria-label={`Move ${it.name} down`} data-catalog-down className={ui.ghost} disabled={disabled || pos >= o.shownIds.length - 1} onClick={() => move(it.id, 1)}><ArrowDown size={12} /></button>
                      </span>
                    ) : null}
                  </li>
                )
              })}
            </ul>
            <div className="flex flex-wrap items-end gap-3">
              {o.kind === 'gallery' ? (
                <label className="grid gap-1 text-[10px] text-white/40">Layout
                  <select data-gallery-layout className={ui.input} value={sel.layout && sel.layout !== 'cards' ? sel.layout : o.layout || 'grid'} disabled={disabled} onChange={(e) => set({ layout: e.target.value as CatalogSel['layout'] })}>
                    <option value="grid">Grid</option><option value="carousel">Carousel (swipe or scroll)</option><option value="masonry">Masonry (mixed heights)</option>
                  </select>
                </label>
              ) : o.kind === 'faqs' || o.kind === 'offers' || o.kind === 'contact' ? null : (
              <label className="grid gap-1 text-[10px] text-white/40">Layout
                <select data-catalog-layout className={ui.input} value={sel.layout === 'cards' ? 'cards' : 'design'} disabled={disabled} onChange={(e) => set({ layout: e.target.value === 'cards' ? 'cards' : undefined })}>
                  <option value="design">{o.target?.type === 'FeaturesCard' ? "The design's own list (name, price, short text)" : 'Cards (pictures, price, text, approved link)'}</option>
                  {o.target?.type === 'FeaturesCard' || sel.layout === 'cards' ? <option value="cards">Cards with pictures and approved links (a new section)</option> : null}
                </select>
              </label>
              )}
              <label className="grid gap-1 text-[10px] text-white/40">How many to show (up to {o.maxLimit || CATALOG_CAPS.max})
                <input data-catalog-limit type="number" min={1} max={o.maxLimit || CATALOG_CAPS.max} className={`${ui.input} w-24`} value={sel.limit ?? o.limit} disabled={disabled} onChange={(e) => set({ limit: Math.max(1, Math.min(o.maxLimit || CATALOG_CAPS.max, Math.round(Number(e.target.value)) || 1)) })} />
              </label>
              <label className="grid gap-1 text-[10px] text-white/40 flex-1 min-w-[10rem]">Put first (a word like the prospect&apos;s industry)
                <input data-catalog-pin className={ui.input} maxLength={60} placeholder="optional" value={pin} disabled={disabled} onChange={(e) => set({ pin: e.target.value })} />
              </label>
              {onApply ? <button type="button" data-catalog-apply={o.kind} className={ui.ghost} disabled={disabled || !o.shownIds.length} onClick={() => onApply(o.kind)}>Apply {o.label.toLowerCase()} to the page</button> : null}
            </div>
          </fieldset>
        )
      })}
    </div>
  )
}

/** Description ideas for the page's description boxes. `log` holds what was applied here, so undo can put the old text back. */
export function DescriptionPanel({ profile, getDoc, setDoc, baseline, objective, prefer, onMessage }: {
  profile: any
  getDoc: () => Doc
  setDoc: (doc: Doc, change?: Change | null) => void
  baseline?: any
  objective?: string
  prefer?: any
  onMessage?: (text: string) => void
}) {
  const [picked, setPicked] = useState<Record<string, { id: string; text: string }>>({})
  const [log, setLog] = useState<Change[]>([])
  const [tick, setTick] = useState(0)
  const doc = getDoc()
  const res = useMemo(() => (profile && doc?.puck ? descriptionCandidates(profile, doc, { objective, prefer }) : null), [profile, doc?.puck, doc?.publish, objective, tick]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!res || !res.order.length) return null
  const last = log[log.length - 1]
  const lastFor = (slot: string) => [...log].reverse().find((c) => c.slot === slot)?.next || ''
  const apply = (slot: string, cand: any, text: string) => {
    const cur = getDoc()
    const c = { ...cand, text }
    let r = applyDescription(cur, slot, c, { baseline, lastApplied: lastFor(slot) })
    if (!r.applied && r.reason === 'typed') {
      if (!window.confirm(`You typed the current text. Replace it?\n\nNow: "${r.change?.old}"\nNew: "${text}"`)) return
      r = applyDescription(cur, slot, c, { baseline, lastApplied: lastFor(slot), confirmed: true })
    }
    if (!r.applied || !r.change) { onMessage?.(r.reason === 'short' ? 'That text is too short for a search description.' : 'That text box is no longer on the page.'); return }
    setLog((l) => [...l, r.change]); setDoc(r.doc, r.change); setTick((t) => t + 1)
  }
  const undo = () => {
    if (!last) return
    const u = undoDescription(getDoc(), last)
    if (!u.restored) onMessage?.('You changed that text after applying the idea, so it was left as it is.')
    else setDoc(u.doc, null)
    setLog((l) => l.slice(0, -1)); setTick((t) => t + 1)
  }
  return (
    <details data-descriptions className={`${ui.panel} text-xs`}>
      <summary className="cursor-pointer font-bold text-white">Description ideas from your approved facts</summary>
      <div className="grid gap-3 mt-3">
        <p className="text-white/50">Taken word for word from your approved description, services, products, place and live offer: no rankings, guarantees or numbers that are not yours, and no customer quotes. Pick one, change the words if you like, review it, then apply it. You can undo it.</p>
        {res.note ? <p data-description-note className="text-amber-200">{res.note}</p> : null}
        {res.order.map((key: string) => {
          const s = res.slots[key]
          const sel = picked[key]
          const cand = s.candidates.find((c: any) => c.id === sel?.id)
          const text = sel?.text ?? ''
          const plan = cand ? planDescription(doc, key, { ...cand, text }, { baseline, lastApplied: lastFor(key) }) : null
          const len = Array.from(text).length
          const tooLong = len > s.limit
          const tooShort = !!s.min && len < s.min
          return (
            <div key={key} data-description-slot={key} className="grid gap-1">
              <div className="flex flex-wrap items-center gap-2"><span className="font-bold text-white">{s.label}</span><span className="text-white/40">in the {s.box}, {s.min ? `${s.min} to ` : 'up to '}{s.limit} characters</span></div>
              {s.candidates.length ? (
                <ul className="grid gap-1">
                  {s.candidates.map((c: any) => (
                    <li key={c.id}>
                      <button type="button" data-description-candidate={c.id} aria-pressed={sel?.id === c.id} onClick={() => setPicked((p) => ({ ...p, [key]: { id: c.id, text: c.text } }))} className={`w-full text-left rounded-lg border px-2 py-1 ${sel?.id === c.id ? 'border-primary bg-primary/10' : 'border-white/10 bg-white/5 hover:border-white/20'}`}>
                        <span className="text-white break-words">{c.text}</span>
                        <span data-description-from className="block text-[10px] text-white/50">from: {c.from} · formula: {c.formula}{c.shortened ? ' · shortened to fit' : ''}</span>
                        <span data-description-length className="block text-[10px] text-white/40">{c.length}/{c.limit} characters{s.min ? (c.check?.state === 'ok' ? ` · good length (${s.min}-${s.limit})` : ` · ${c.check?.state || ''}`) : ''}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-white/40">No approved facts for this box yet.</p>}
              {cand && plan ? (
                <div data-description-review className="grid gap-1 rounded-lg border border-white/10 p-2">
                  <label className="grid gap-1"><span data-description-counter className="text-[10px] text-white/40">Edit the words ({len}/{s.limit}{s.min ? `, at least ${s.min}` : ''})</span>
                    <textarea data-description-edit rows={3} className={ui.input} value={text} onChange={(e) => { const v = e.target.value; setPicked((p) => ({ ...p, [key]: { id: cand.id, text: v } })) }} />
                  </label>
                  {s.min ? <div data-description-check className={tooLong || tooShort ? 'text-amber-300' : 'text-emerald-300'}>{tooShort ? `Too short: ${len} characters, at least ${s.min} are needed.` : tooLong ? `Too long: ${len} characters, at most ${s.limit}.` : `Good length: ${len} characters.`}</div> : tooLong ? <div className="text-amber-300">Too long for this box.</div> : null}
                  <div data-description-diff className="text-[11px] text-white/60 break-words"><span className="text-white/40">Now:</span> {plan.old || '(empty)'}<br /><span className="text-white/40">New:</span> {text || '(empty)'}</div>
                  {plan.userTyped ? <div data-description-typed className="text-amber-300">You typed the current text. You will be asked before it is replaced.</div> : null}
                  <div><button type="button" data-description-apply className={ui.ghost} disabled={!text.trim() || tooLong || tooShort} onClick={() => apply(key, cand, text.trim())}>Apply to the page</button></div>
                </div>
              ) : null}
            </div>
          )
        })}
        {res.held?.length ? <details className="text-white/40"><summary className="cursor-pointer">{res.held.length} idea{res.held.length === 1 ? '' : 's'} left out</summary><ul data-description-held className="list-disc pl-4 mt-1">{res.held.map((h: any, i: number) => <li key={`${h.id}-${i}`}>&quot;{h.text}&quot; ({h.from}): {h.reason}</li>)}</ul></details> : null}
        {last ? (
          <div data-description-applied className="flex flex-wrap items-center gap-2 text-white/70">
            <span>Applied to the {last.label}: &quot;{last.next}&quot; (from: {last.from}).</span>
            <button type="button" data-description-undo className={ui.ghost} onClick={undo}><Undo2 size={12} /> Undo</button>
          </div>
        ) : null}
      </div>
    </details>
  )
}

/** "Refresh from approved profile": re-applies only what was filled automatically and has not been changed by hand since. */
export function RefreshFromProfile({ profile, getDoc, setDoc, objective, prefer }: {
  profile: any
  getDoc: () => Doc
  setDoc: (doc: Doc) => void
  objective?: string
  prefer?: any
}) {
  const [result, setResult] = useState<any>(null)
  const [undoable, setUndoable] = useState<{ before: Doc; changes: Change[] } | null>(null)
  const run = (confirm: { ids?: string[]; paths?: string[] } = {}) => {
    const before = getDoc()
    const r = refreshFromProfile(before, profile, { objective, prefer, confirmIds: confirm.ids || [], confirmPaths: confirm.paths || [] })
    if (r.changes.length) { setDoc(r.doc); setUndoable({ before, changes: r.changes }) }
    setResult(r)
  }
  const undo = () => {
    if (!undoable) return
    const u = undoChanges(getDoc(), undoable.changes)
    setDoc(u.doc); setUndoable(null); setResult((r: any) => (r ? { ...r, undone: u } : r))
  }
  const force = (k: any) => {
    if (!window.confirm(`You changed "${k.label}" by hand. Replace it with what your approved profile says?`)) return
    run(k.path ? { paths: [k.path] } : { ids: [k.id] })
  }
  return (
    <div data-refresh-from-profile className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" data-refresh-approved className={ui.ghost} onClick={() => run()}><RefreshCw size={12} /> Refresh from approved profile</button>
        {undoable ? <button type="button" data-refresh-undo className={ui.ghost} onClick={undo}><Undo2 size={12} /> Undo the refresh</button> : null}
      </div>
      {result ? (
        <div data-refresh-result role="status" className="grid gap-1 text-[11px] text-white/70">
          {result.undone ? <p data-refresh-undone>Undone ({result.undone.restored} restored{result.undone.skipped ? `, ${result.undone.skipped} left as they are because you changed them again` : ''}).</p> : null}
          {result.refreshed.length ? <p data-refresh-refreshed>Refreshed: {result.refreshed.map((r: any) => r.label).join(', ')}.</p> : null}
          {result.unchanged.length ? <p>Already up to date: {result.unchanged.map((r: any) => r.label).join(', ')}.</p> : null}
          {result.emptied.length ? <p data-refresh-emptied className="text-amber-300">{result.emptied.map((r: any) => `${r.label}: ${r.why}`).join(' ')}</p> : null}
          {result.gone.length ? <p className="text-white/50">{result.gone.map((r: any) => `${r.label}: ${r.why}`).join(' ')}</p> : null}
          {result.kept.length ? (
            <ul data-refresh-kept className="grid gap-1">
              {result.kept.map((k: any) => (
                <li key={k.id || k.path} className="flex flex-wrap items-center gap-2 text-white/60">
                  <span>{k.label}: {k.why}</span>
                  <button type="button" data-refresh-force className={ui.ghost} onClick={() => force(k)}>Replace it anyway</button>
                </li>
              ))}
            </ul>
          ) : null}
          {!result.refreshed.length && !result.kept.length && !result.emptied.length && !result.gone.length ? <p data-refresh-nothing>Nothing to refresh: no section was filled automatically, or all are up to date.</p> : null}
        </div>
      ) : null}
    </div>
  )
}


/** Task 05: which approved product or service the page promotes, and which video plays. Only approved items are listed; "first discovered" is the default (nothing chosen). */
export function FeaturedPicker({ profile, value, onChange, disabled }: { profile: any; value?: any; onChange: (choice: any) => void; disabled?: boolean }) {
  const cand = useMemo(() => featuredCandidates(profile), [profile])
  const cur = sanitizeFeatured(value) || {}
  const item = cur.id ? `${cur.kind}:${cur.id}` : ''
  const set = (patch: any) => onChange(sanitizeFeatured({ ...cur, ...patch }))
  if (!cand.products.length && !cand.services.length && !cand.videos.length) return null
  return (
    <fieldset data-featured-picker className={`${ui.panel} grid gap-2 min-w-0`}>
      <legend className="text-xs font-bold text-white px-1">Featured item <VpTip id="featuredItem" /></legend>
      <p className="text-[11px] text-white/50">The product or service this page promotes. Its name, text, price, picture and button fill the top of the page. Only items you approved are listed; text you typed yourself is kept.</p>
      <label className="grid gap-1 text-xs text-white/70">Product or service
        <select data-featured-item className={ui.input} value={item} disabled={disabled} onChange={(e) => { const [kind, ...id] = e.target.value.split(':'); set(e.target.value ? { kind, id: id.join(':') } : { kind: '', id: '' }) }}>
          <option value="">Automatic (the business&apos;s main details)</option>
          {cand.services.length ? <optgroup label="Services">{cand.services.map((o: any) => <option key={o.id} value={`services:${o.id}`}>{o.name}</option>)}</optgroup> : null}
          {cand.products.length ? <optgroup label="Products">{cand.products.map((o: any) => <option key={o.id} value={`products:${o.id}`}>{o.name}</option>)}</optgroup> : null}
        </select>
      </label>
      {cand.videos.length ? (
        <label className="grid gap-1 text-xs text-white/70"><span>Video <VpTip id="featuredVideo" /></span>
          <select data-featured-video className={ui.input} value={cur.video || ''} disabled={disabled} onChange={(e) => set({ video: e.target.value })}>
            <option value="">The page&apos;s own video</option>
            {cand.videos.map((v: any) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </label>
      ) : null}
    </fieldset>
  )
}

/** All three, for an open page. `profile` is the reviewed profile; the panels read only what is approved in it. */
export function SectionsPanel({ profile, getDoc, setDoc, baseline, objective, prefer, defaultOpen = false, onProfile }: {
  profile: any
  getDoc: () => Doc
  setDoc: (doc: Doc) => void
  baseline?: any
  objective?: string
  prefer?: any
  defaultOpen?: boolean
  /** The saved profile changed (the featured choice is kept on it, so it is saved with the page). */
  onProfile?: (p: any) => void
}) {
  const [sels, setSels] = useState<CatalogSelections>({})
  const [tick, setTick] = useState(0)
  const [log, setLog] = useState<Change[]>([])
  const [message, setMessage] = useState('')
  const doc = getDoc()
  const overview = useMemo(() => (profile && doc?.puck ? catalogOverview(profile, doc.puck, sels, { prefer }) : []), [profile, doc?.puck, sels, tick]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!profile) return null
  const apply = (kind: string, confirmed = false): void => {
    const cur = getDoc()
    const r = applyCatalog(cur.puck, profile, kind, sels[kind] || {}, { confirmed, prefer })
    if (!r.applied && (r.reason === 'edited' || r.reason === 'unmarked')) {
      if (!window.confirm(r.reason === 'edited' ? 'You changed this section by hand. Replace its cards with your approved items?' : 'The design already has text in this section. Replace it with your approved items?')) return
      return apply(kind, true)
    }
    if (!r.applied || !r.change) { setMessage(r.reason === 'too-few' ? 'A gallery needs at least 2 approved pictures.' : 'Nothing approved to put here yet.'); return }
    setLog((l) => [...l, r.change]); setDoc({ ...cur, puck: r.data }); setTick((t) => t + 1)
    setMessage(`${r.change.label}: ${r.change.shown} of ${r.change.total} shown.`)
  }
  const choose = (choice: any): void => {
    const cur = getDoc()
    let puck = applyFeatured(cur.puck, profile, choice).puck
    puck = applyFeaturedVideo(puck, profile, choice).puck
    setDoc({ ...cur, puck }); onProfile?.({ ...profile, featured: choice || undefined }); setTick((t) => t + 1)
    setMessage(choice?.id ? 'The page now promotes your chosen item. Anything you typed yourself was kept.' : 'Featured item cleared.')
  }
  const undo = () => {
    const last = log[log.length - 1]; if (!last) return
    const u = undoChanges(getDoc(), [last])
    if (u.restored) setDoc(u.doc); else setMessage('You changed that section after applying it, so it was left as it is.')
    setLog((l) => l.slice(0, -1)); setTick((t) => t + 1)
    if (u.restored) setMessage('Undone.')
  }
  return (
    <details data-sections-panel open={defaultOpen || undefined} className={`${ui.panel} text-xs`}>
      <summary className="cursor-pointer font-bold text-white">Products, services, pictures, questions, offers, contact details and descriptions from your approved profile</summary>
      <div className="grid gap-3 mt-3">
        <p className="text-white/50">Only items you approved are used. Pick which ones appear and in what order, apply, and undo. Text you typed is never replaced without asking.</p>
        <FeaturedPicker profile={profile} value={profile?.featured} onChange={choose} />
        <CatalogPicker overview={overview} onChange={(k, s) => setSels((p) => ({ ...p, [k]: s }))} onApply={(k) => apply(k)} />
        {log.length ? <div data-catalog-applied className="flex flex-wrap items-center gap-2 text-white/70"><span>Last change: {log[log.length - 1].label}.</span><button type="button" data-catalog-undo className={ui.ghost} onClick={undo}><Undo2 size={12} /> Undo</button></div> : null}
        {message ? <p role="status" data-sections-message className="text-white/60">{message}</p> : null}
        <DescriptionPanel profile={profile} getDoc={getDoc} setDoc={(d) => { setDoc(d); setTick((t) => t + 1) }} baseline={baseline} objective={objective} prefer={prefer} onMessage={setMessage} />
        <RefreshFromProfile profile={profile} getDoc={getDoc} setDoc={(d) => { setDoc(d); setTick((t) => t + 1) }} objective={objective} prefer={prefer} />
      </div>
    </details>
  )
}
