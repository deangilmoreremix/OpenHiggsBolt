'use client'

import { useMemo, useState } from 'react'
import type { Customer } from './useCustomers'
import { ui } from './ui'
import { profileForPage } from '../../lib/landingPages/customerProfile.js'

type Suggestions = {
  headlines: string[]
  offers: { text: string; source: string }[]
  businessLinks: { text: string; url: string; source: string }[]
  sellingPoints: { text: string; source: string }[]
}
const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return u } }

/** Which customers a new page is for. Default: the active customer (or the only one); "all" for hand-in contacts. */
export function useCustomerChoice(customers: Customer[], activeId: string, preselect: 'active' | 'all' = 'active') {
  const [touched, setTouched] = useState<Set<string> | null>(null)
  const [brandOn, setBrandOn] = useState(true)
  const [imageOn, setImageOn] = useState(true)
  const chosen = useMemo(() => touched ?? new Set(preselect === 'all' ? customers.map((c) => c.id) : activeId ? [activeId] : customers.length === 1 ? [customers[0].id] : []), [touched, preselect, customers, activeId])
  const selected = useMemo(() => customers.filter((c) => chosen.has(c.id)), [customers, chosen])
  return {
    chosen, selected,
    brand: brandOn && selected.length === 1, brandOn, setBrandOn,
    image: imageOn, imageOn, setImageOn,
    clear: () => setTouched(new Set()),
    toggle: (id: string) => { const next = new Set(chosen); if (next.has(id)) next.delete(id); else next.add(id); setTouched(next) },
  }
}

export type CustomerChoice = ReturnType<typeof useCustomerChoice>

export default function CustomerPanel({ customers, loading, choice }: { customers: Customer[]; loading: boolean; choice: CustomerChoice }) {
  const n = choice.selected.length
  return (
    <section data-customer-panel className="rounded-xl border border-white/10 bg-white/[0.04] p-3 mb-4" aria-label="Personalize for">
      <div className="text-[11px] font-bold uppercase tracking-widest text-white/60 mb-2">Personalize for</div>
      {loading && !customers.length ? <div className="text-xs text-white/40">Looking for your customers…</div> : null}
      {!loading && !customers.length ? <div className="text-xs text-white/40">No customer found yet. Add one in the Personalization window (Find your business) and it appears here with their logo, colours and details.</div> : null}
      {customers.length ? (
        <>
          <label className="flex items-center gap-2 text-sm text-white/80 mb-1 cursor-pointer">
            <input type="checkbox" data-customer-none checked={n === 0} onChange={choice.clear} /> Nobody (plain design)
          </label>
          <div data-customer-list className="max-h-36 overflow-y-auto grid gap-1 custom-scrollbar">
            {customers.map((c) => (
              <label key={c.id} className="flex items-center gap-2 text-sm text-white cursor-pointer">
                <input type="checkbox" data-customer-id={c.id} checked={choice.chosen.has(c.id)} onChange={() => choice.toggle(c.id)} />
                <span>{c.label}</span>
                <span className="text-xs text-white/40">{[c.tokens.firstname && `${c.tokens.firstname} ${c.tokens.lastname || ''}`.trim(), c.tokens.city, c.source === 'lead' ? 'lead' : ''].filter(Boolean).join(' · ')}</span>
              </label>
            ))}
          </div>
          <label className={`flex items-center gap-2 text-xs mt-2 cursor-pointer ${n === 1 ? '' : 'opacity-50'}`}>
            <input type="checkbox" data-customer-brand disabled={n !== 1} checked={choice.brand} onChange={(e) => choice.setBrandOn(e.target.checked)} /> Write their logo, colour, name and details into the page
          </label>
          {n === 1 && choice.selected[0]?.image ? (
            <label className="flex items-center gap-2 text-xs mt-2 cursor-pointer">
              <input type="checkbox" data-customer-image checked={choice.imageOn} onChange={(e) => choice.setImageOn(e.target.checked)} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={choice.selected[0].image} alt="" className="h-7 w-7 rounded object-cover" /> Use their personalized image in the video slot
            </label>
          ) : null}
          {n === 1 && choice.selected[0]?.profile ? <FromWebsite s={profileForPage(choice.selected[0]) as Suggestions | null} /> : null}
          <div className={`${ui.label} mt-1 normal-case tracking-normal`}>
            {n === 0 ? 'The design is used as is.' : n === 1 ? 'A personal link is made for them, so their name, company and city fill in on the page.' : `One page, ${n} personal links (their own name, company and city on each). The page itself stays generic.`}
          </div>
        </>
      ) : null}
    </section>
  )
}

/** Read-only: what was found on their own website, with where. Copy what you want into the page yourself. */
function FromWebsite({ s }: { s: Suggestions | null }) {
  if (!s) return null
  const rows: Array<[string, string, string]> = [
    ...s.headlines.map((t): [string, string, string] => ['Headline', t, '']),
    ...s.offers.map((o): [string, string, string] => ['Offer', o.text, o.source]),
    ...s.businessLinks.map((l): [string, string, string] => ['Their link', `${l.text} — ${l.url}`, l.source]),
    ...s.sellingPoints.map((p): [string, string, string] => ['Why choose them', p.text, p.source]),
  ].slice(0, 8)
  if (!rows.length) return null
  return (
    <div data-from-website className="mt-2 rounded-lg border border-white/10 p-2">
      <div className="text-[11px] font-bold uppercase tracking-widest text-white/60">From their website</div>
      <div className="text-[11px] text-white/40 mb-1">Suggestions only. Check them before using. Your own call to action is not replaced.</div>
      <ul className="grid gap-1">
        {rows.map(([k, v, src], i) => (
          <li key={i} className="text-xs text-white/80">
            <span className="text-white/40">{k}: </span>{v}{' '}
            {src ? <a href={src} target="_blank" rel="noopener noreferrer" className="text-white/40 underline">{hostOf(src)}</a> : null}
          </li>
        ))}
      </ul>
    </div>
  )
}
