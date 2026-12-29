'use client'
/**
 * The three panels of the "Create from website" flow that sit between "owner approved the facts" and "the page is open in the editor":
 *   RecommendedDesigns  VP-014  the top 3 designs for the business with live previews, reasons, missing data and a way to pick any other design
 *   CreationSummary     VP-013  what will be filled (and from which approved items) and what stays as the design's own text
 *   HeadlinePanel       VP-015  headline / subheadline / button-text candidates for the page's existing text boxes: edit, review, apply, undo
 * Nothing here saves or publishes anything; the picker modal owns the page.
 */
import { useMemo, useState } from 'react'
import DesignPreview from './DesignPreview'
import { KIND_LABEL } from '@/src/lib/landingPages/enhance/creationSummary.js'
import { SLOT_LABEL, SLOT_ORDER, planHeadline } from '@/src/lib/landingPages/enhance/pageHeadlines.js'
import { ui } from './ui'

type Rec = { id: string; name: string; score: number; rank: number; reasons: string[]; missing: string[]; warnings: string[]; whyThis: string; fit: string }

export function RecommendedDesigns({ rec, templates, disabled, onChoose }: {
  rec: { top: Rec[]; all: Rec[]; fallback: boolean; fallbackWhy: string }
  templates: any[]
  disabled?: boolean
  onChoose: (id: string) => void
}) {
  const byId = useMemo(() => new Map(templates.map((t) => [t.id, t])), [templates])
  const [showAll, setShowAll] = useState(false)
  return (
    <div data-recommendations className="grid gap-3">
      {rec.fallback ? <div role="status" data-recommend-fallback className={ui.warn}>{rec.fallbackWhy}</div> : null}
      <div className="grid gap-3 sm:grid-cols-3">
        {rec.top.map((x) => {
          const t = byId.get(x.id)
          if (!t) return null
          return (
            <div key={x.id} data-recommended-card={x.id} className={`${ui.card} grid gap-2 content-start`}>
              <button type="button" data-recommended={x.id} disabled={disabled} onClick={() => onChoose(x.id)} className="text-left grid gap-1 hover:opacity-90 transition-opacity">
                <span className="block mb-1"><DesignPreview data={t.puckData} label={t.name} /></span>
                <span className="block text-xs font-bold text-white">{x.rank === 1 ? 'Best fit: ' : `Fit ${x.rank}: `}{t.name}</span>
                <span data-match-reasons className="block text-[11px] text-white/60">{x.reasons.length ? x.reasons.map((r) => <span key={r} className="block">{r}</span>) : <span className="block">A flexible starting point</span>}</span>
                {x.missing.length ? <span data-match-missing className="block text-[11px] text-white/50">Would need: {x.missing.join('; ')}</span> : null}
                {x.warnings.length ? <span data-match-warning className="block text-[11px] text-amber-300">{x.warnings[0]}</span> : null}
              </button>
              <details className="text-[11px] text-white/50"><summary className="cursor-pointer text-white/70" data-why-this>Why this one</summary><p data-why-text className="mt-1">{x.whyThis}</p></details>
            </div>
          )
        })}
      </div>
      <div>
        <button type="button" data-show-all-designs aria-expanded={showAll} className={ui.ghost} onClick={() => setShowAll((v) => !v)}>{showAll ? 'Hide the other designs' : `Choose a different design (${rec.all.length})`}</button>
      </div>
      {showAll ? (
        <div data-all-designs className="grid gap-2 grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 max-h-[50vh] overflow-y-auto custom-scrollbar p-1">
          {rec.all.map((x) => {
            const t = byId.get(x.id)
            return t ? (
              <button key={x.id} type="button" data-pick-design={x.id} disabled={disabled} onClick={() => onChoose(x.id)} className={`${ui.card} text-left hover:border-primary/50 transition-colors`}>
                <div className="mb-1"><DesignPreview data={t.puckData} label={t.name} /></div>
                <div className="text-[11px] font-bold text-white leading-tight">{x.rank}. {t.name}</div>
                <div className="text-[10px] text-white/40 line-clamp-2">{x.reasons[0] || 'A flexible starting point'}</div>
              </button>
            ) : null
          })}
        </div>
      ) : null}
    </div>
  )
}

export function CreationSummary({ summary, designName, hasVideo, busy, onCreate, onBack, children }: {
  summary: any
  designName: string
  hasVideo: boolean
  busy?: boolean
  onCreate: () => void
  onBack: () => void
  children?: React.ReactNode
}) {
  if (!summary) return null
  const kinds = Object.entries(summary.approved as Record<string, number>).filter(([, n]) => n > 0)
  const unused = Object.entries(summary.notUsed as Record<string, number>).filter(([, n]) => n > 0)
  const samples = summary.placeholders.filter((p: any) => p.sample)
  const others = summary.placeholders.filter((p: any) => !p.sample)
  return (
    <div data-creation-summary className="grid gap-4 grid-cols-[minmax(0,1fr)] [&>*]:min-w-0">
      <p className="text-xs text-white/60">Before the page is created: this is what {designName} will be filled with, and what stays as the design&apos;s own text. Nothing is published, and only approved details are used.</p>
      <div className={`${ui.panel} grid gap-2`}>
        <div className={ui.label}>Filled from your approved details ({summary.filled.length})</div>
        {summary.filled.length ? (
          <ul data-summary-filled className="grid gap-1 text-xs text-white/80">
            {summary.filled.map((f: any) => <li key={f.id}><span className="font-bold text-white">{f.label}</span><span className="text-white/50"> from {f.from}</span>{f.suggestion ? <span className="text-amber-300"> (a suggestion you can edit)</span> : null}</li>)}
          </ul>
        ) : <p data-summary-nothing className="text-xs text-white/50">Nothing was approved for this design to fill, so the page opens with the design&apos;s own text. You can still edit every word.</p>}
        {kinds.length ? <p className="text-[11px] text-white/40">Approved: {kinds.map(([k, n]) => `${n} ${KIND_LABEL[k] || k}`).join(', ')}.</p> : null}
        {summary.brand.logo || summary.brand.colours || summary.brand.fonts ? <p data-summary-brand className="text-[11px] text-white/40">Brand taken from your approved details: {[summary.brand.logo ? 'logo' : '', summary.brand.colours ? 'colours' : '', summary.brand.fonts ? 'fonts' : ''].filter(Boolean).join(', ')}.</p> : null}
      </div>
      {summary.logos?.length || summary.contactNote ? (
        <div data-summary-logos className={`${ui.panel} grid gap-1`}>
          <div className={ui.label}>Logo and contact section</div>
          {(summary.logos || []).map((l: any) => <p key={l.slot} data-summary-logo={l.slot} className="text-xs text-white/70"><span className="font-bold text-white">{l.label}</span>: {l.reason}{l.warnings?.length ? <span className="text-amber-300"> {l.warnings[0]}</span> : null}</p>)}
          {summary.contactNote ? <p data-summary-contact-note className="text-[11px] text-white/50">{summary.contactNote}</p> : null}
        </div>
      ) : null}
      {summary.reviewLater.length ? (
        <div className={`${ui.panel} grid gap-1`}>
          <div className={ui.label}>Found, but left for you to review in the editor ({summary.reviewLater.length})</div>
          <ul data-summary-review className="text-xs text-white/60 grid gap-1">{summary.reviewLater.map((r: any) => <li key={r.id}>{r.label}: {r.why}</li>)}</ul>
        </div>
      ) : null}
      <div className={`${ui.panel} grid gap-1`}>
        <div className={ui.label}>Stays as the design&apos;s own text ({summary.placeholders.length} section{summary.placeholders.length === 1 ? '' : 's'})</div>
        {samples.length ? <p data-summary-samples className="text-xs text-amber-200">Sample names, numbers or quotes made up by the design. Replace them before you publish: {samples.map((s: any) => s.title || s.type).join(', ')}.</p> : null}
        {others.length ? <p data-summary-placeholders className="text-xs text-white/60">Other text from the design: {others.map((s: any) => s.title || s.type).join(', ')}.</p> : null}
        {!summary.placeholders.length ? <p className="text-xs text-white/50">Every section has something from your details.</p> : null}
        {summary.unplaced.length ? <ul data-summary-unplaced className="text-xs text-white/60 list-disc pl-4">{summary.unplaced.map((u: any) => <li key={u.what}>{u.what}: {u.why}</li>)}</ul> : null}
      </div>
      {unused.length ? <p data-summary-unused className="text-[11px] text-white/40">Not used, because you have not approved them: {unused.map(([k, n]) => `${n} ${KIND_LABEL[k] || k}`).join(', ')}.</p> : null}
      {children}
      <div className="flex flex-wrap gap-2 items-center">
        <button type="button" data-create-page className={ui.primary} disabled={!!busy || !hasVideo} onClick={() => { if (!summary.filled.length && !window.confirm('Nothing from this business was approved, so the page will open with the design\'s own sample wording. Create it anyway?')) return; onCreate() }}>Create the page and open the editor</button>
        <button type="button" className={ui.ghost} onClick={onBack}>Back to designs</button>
        {!hasVideo ? <span data-need-video className="text-xs text-amber-300">Choose the video or picture first.</span> : null}
      </div>
    </div>
  )
}

type Change = { slot: string; path: string; old: string; next: string; from: string }

export function HeadlinePanel({ result, puck, baseline, log, onApply, onUndo }: {
  result: any
  puck: any
  baseline: any
  log: Change[]
  onApply: (slot: string, text: string, from: string) => void
  onUndo: () => void
}) {
  const [picked, setPicked] = useState<Record<string, { id: string; text: string }>>({})
  const slots = SLOT_ORDER.filter((s: string) => result?.slots?.[s])
  if (!slots.length) return null
  const last = log[log.length - 1]
  return (
    <details data-headlines className={`${ui.panel} text-xs`}>
      <summary className="cursor-pointer font-bold text-white">Headline ideas from your approved facts</summary>
      <div className="grid gap-3 mt-3">
        <p className="text-white/50">Written from your approved details only: no rankings, no claims, no numbers that are not yours. Pick one, change the words if you like, review the change, then apply it. You can undo it.</p>
        {result.note ? <p data-headline-note className="text-amber-200">{result.note}</p> : null}
        {slots.map((slot: string) => {
          const s = result.slots[slot]
          const sel = picked[slot]
          const cand = s.candidates.find((c: any) => c.id === sel?.id)
          const text = sel?.text ?? ''
          const plan = cand ? planHeadline(puck, slot, { ...cand, text }, { baseline }) : null
          const over = text.length > s.limit
          return (
            <div key={slot} data-headline-slot={slot} className="grid gap-1">
              <div className="flex items-center gap-2"><span className="font-bold text-white">{SLOT_LABEL[slot]}</span><span className="text-white/40">in the {s.box}, up to {s.limit} characters</span></div>
              {s.candidates.length ? (
                <ul className="grid gap-1">
                  {s.candidates.map((c: any) => (
                    <li key={c.id}>
                      <button type="button" data-headline-candidate={c.id} aria-pressed={sel?.id === c.id} onClick={() => setPicked((p) => ({ ...p, [slot]: { id: c.id, text: c.text } }))} className={`w-full text-left rounded-lg border px-2 py-1 ${sel?.id === c.id ? 'border-primary bg-primary/10' : 'border-white/10 bg-white/5 hover:border-white/20'}`}>
                        <span className="text-white">{c.text}</span>
                        <span data-candidate-from className="block text-[10px] text-white/50">from: {c.from} · formula: {c.formula}{c.shortened ? ' · shortened to fit' : ''}{c.sourceKind === 'generic' ? ' · general wording, no business fact' : ''}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-white/40">No approved facts for this box yet.</p>}
              {cand && plan ? (
                <div data-headline-review className="grid gap-1 rounded-lg border border-white/10 p-2">
                  <label className="grid gap-1"><span className="text-[10px] text-white/40">Edit the words ({text.length}/{s.limit})</span>
                    <input data-headline-edit className={ui.input} value={text} onChange={(e) => { const v = e.target.value; setPicked((p) => ({ ...p, [slot]: { id: cand.id, text: v } })) }} />
                  </label>
                  <div data-headline-diff className="text-[11px] text-white/60"><span className="text-white/40">Now:</span> {plan.old || '(empty)'}<br /><span className="text-white/40">New:</span> {text || '(empty)'}</div>
                  {plan.userTyped ? <div data-headline-typed className="text-amber-300">You typed the current text. You will be asked before it is replaced.</div> : null}
                  {over ? <div className="text-amber-300">Too long for this box.</div> : null}
                  <div><button type="button" data-headline-apply className={ui.ghost} disabled={!text.trim() || over} onClick={() => onApply(slot, text.trim(), cand.from)}>Apply to the page</button></div>
                </div>
              ) : null}
            </div>
          )
        })}
        {result.held?.length ? <details className="text-white/40"><summary className="cursor-pointer">{result.held.length} idea{result.held.length === 1 ? '' : 's'} left out</summary><ul data-headline-held className="list-disc pl-4 mt-1">{result.held.map((h: any) => <li key={h.id}>&quot;{h.text}&quot; ({h.from}): {h.reason}</li>)}</ul></details> : null}
        {last ? (
          <div data-headline-applied className="flex flex-wrap items-center gap-2 text-white/70">
            <span>Applied to the {SLOT_LABEL[last.slot]}: &quot;{last.next}&quot; (from: {last.from}).</span>
            <button type="button" data-headline-undo className={ui.ghost} onClick={onUndo}>Undo</button>
          </div>
        ) : null}
      </div>
    </details>
  )
}
