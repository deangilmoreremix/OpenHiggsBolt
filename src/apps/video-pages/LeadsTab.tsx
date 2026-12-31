'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Download } from 'lucide-react'
import { fetchPageStats, fetchReplyUrl, getFormSettings, listPageLeads, reviewReply, saveFormSettings, testFormWebhooks, testOwnerEmailAlert, fetchDeliveryLog } from '@/src/lib/landingPages/api.js'
import { cell } from '@/src/lib/landingPages/csv.js'
import { REPLY_KEY, REVIEW_LABEL, isReplyPathOf, reviewOf } from '@/src/lib/landingPages/videoReply.js'
import { QUALIFICATION_PRESETS, sanitizeAttribution, scoreLead, sourceBucket } from '@/src/lib/landingPages/enhance/formRules.js'
import { leadFieldTokens } from '@/src/lib/landingPages/optin/leadClient.js'
import { storableKey } from '@/src/lib/landingPages/leadPipeline.js'
import QualificationPanel from './QualificationPanel'
import Disclosure from './Disclosure'
import { ui } from './ui'

export type Attribution = { source?: string; medium?: string; campaign?: string; term?: string; content?: string; referrerHost?: string; landingPath?: string; variant?: string }
type Lead = { id: string; contactId: string | null; who: string; kind?: string; createdAt: string; answers: Record<string, string>; /** Stored by the server with the lead (VP-079). */ attribution?: Attribution | null; /** How many earlier leads on this page have the same e-mail address (flag only; nothing is merged). */ repeatCount?: number; /** The owner's review of a video reply (approved / rejected; pending until reviewed). */ replyReview?: 'pending' | 'approved' | 'rejected' }
export const KIND_LABEL: Record<string, string> = { 'lead-form': 'Lead Generator', 'list-builder': 'List Builder', personalizer: 'Personalizer' }
type Settings = { webhookEnabled: boolean; webhook: string; webhook2: string; webhook3: string; emailEnabled: boolean; emailAddress: string; emailAddress2: string; emailAddress3: string; espProvider: string; espListId: string; emailOwner?: boolean }
type DeliveryRow = { id: string; channel: 'email' | 'webhook'; host: string; ok: boolean; status: number | null; attempts: number; error: string | null; at: string }

// Spreadsheet formulas are neutralised by cell(); every value is then quoted so the file keeps one shape.
const csvCell = (v: unknown) => { const c = cell(v); return c.startsWith('"') ? c : `"${c}"` }

type Rules = { id?: string; key: string; op: string; value: unknown; points: number; reason?: string }[]
const BAND_LABEL: Record<string, string> = { high: 'High match', medium: 'Medium match', low: 'Low match' }
/** Campaign tags and referrer are shown once, in the Source column, as a safe summary. */
const ATTRIBUTION_KEY = /^(utm_[a-z]+|referrer|referrerHost)$/
export const SCORE_NOTE = 'The score shows how well a lead matches your own scoring rules. It does not predict whether they will buy.'

/** Where a lead came from, from the campaign tags and referring site stored with its answers (never the full address). */
export function leadSource(answers: Record<string, string>, attribution?: Attribution | null): string {
  if (attribution && (attribution.source || attribution.referrerHost)) {
    return sourceBucket(sanitizeAttribution({ search: new URLSearchParams(Object.entries({ utm_source: attribution.source, utm_medium: attribution.medium }).filter(([, v]) => v) as [string, string][]).toString(), referrer: attribution.referrerHost ? `https://${attribution.referrerHost}` : '' }))
  }
  const a = answers || {}
  const params = new URLSearchParams()
  ;(['source', 'medium', 'campaign', 'term', 'content'] as const).forEach((k) => { const v = a[`utm_${k}`] || a[k]; if (v) params.set(`utm_${k}`, String(v)) })
  const ref = String(a.referrer || a.referrerHost || '')
  return sourceBucket(sanitizeAttribution({ search: params.toString(), referrer: ref && !/^https?:/i.test(ref) ? `https://${ref}` : ref }))
}
/** Score of one lead under the owner's rules, with a readable reasons string. Null when the owner has written no rules. */
/**
 * The public form saves answers under each box's label token (NAME, WHEN DO YOU WANT TO START?), while scoring rules are
 * written against the box key (name, timeframe). Add the key as an alias of its token so a rule sees what the lead said.
 */
const normKey = (s: string) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '')
const wordsOf = (s: string) => String(s ?? '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).join(' ').split(' ')
export function answersByRuleKey(rules: Rules | undefined, answers: Record<string, string>, fields: { key?: string; label?: string }[] = []): Record<string, string> {
  const out: Record<string, string> = { ...(answers || {}) }
  const known = [...fields, ...Object.values(QUALIFICATION_PRESETS as Record<string, { key: string; label: string }>)]
  ;(rules || []).forEach((r) => {
    const key = String(r.key || '')
    if (!key || out[key] !== undefined) return
    const def = known.find((f) => f && f.key === key)
    const token = def?.label ? (leadFieldTokens([{ label: def.label }]) as string[])[0] : ''
    const hit = [token, storableKey(token), key.toUpperCase()].find((k) => k && (answers || {})[k] !== undefined)
    if (hit) { out[key] = answers[hit]; return }
    // Stored keys are upper-cased labels ("YOUR NAME", "YOUR EMAIL") while rules use lower-case keys ("name", "email"):
    // fall back to a case- and punctuation-insensitive match (equal, else the key as a whole word of the stored label).
    const nk = normKey(key)
    const stored = Object.keys(answers || {})
    const alias = stored.find((k) => normKey(k) === nk) || (() => { const w = stored.filter((k) => wordsOf(k).includes(key.toLowerCase())); return w.length === 1 ? w[0] : undefined })()
    if (alias !== undefined) out[key] = answers[alias]
  })
  return out
}
export function leadScore(rules: Rules | undefined, answers: Record<string, string>, fields: { key?: string; label?: string }[] = []) {
  if (!rules?.length) return null
  const r = scoreLead(rules, answersByRuleKey(rules, answers, fields)) as { score: number; max: number; band: string; reasons: { points: number; reason: string }[] }
  return { ...r, text: r.reasons.length ? r.reasons.map((x) => `${x.points > 0 ? '+' : ''}${x.points} ${x.reason}`).join('; ') : 'No scoring rule matched' }
}

/** The stored attribution as label/value pairs for the lead detail and the CSV (only what exists). */
export const ATTRIBUTION_FIELDS: [keyof Attribution, string][] = [['source', 'Campaign source'], ['medium', 'Medium'], ['campaign', 'Campaign'], ['term', 'Term'], ['content', 'Content'], ['referrerHost', 'Referring site'], ['landingPath', 'Landing page'], ['variant', 'Variant']]
export const attributionPairs = (a?: Attribution | null): [string, string][] => ATTRIBUTION_FIELDS.filter(([k]) => a && a[k]).map(([k, label]) => [label, String(a![k])])

export const leadsCsv = (rows: Lead[], opts: { rules?: Rules; source?: boolean; fields?: { key?: string; label?: string }[] } = {}) => {
  if (!rows.length) return ''
  const keys = Array.from(new Set(rows.flatMap((r) => Object.keys(r.answers))))
  const hasScore = !!opts.rules?.length
  // Attribution columns appear only when at least one lead has stored attribution, so older exports keep their shape.
  const attrCols = opts.source && rows.some((r) => attributionPairs(r.attribution).length) ? ATTRIBUTION_FIELDS : []
  const hasRepeats = !!opts.source && rows.some((r) => (r.repeatCount || 0) > 0)
  const hasReview = rows.some((r) => reviewOf(r.replyReview) !== 'pending')
  const extra = [...(hasScore ? ['Score', 'Band', 'Reasons'] : []), ...(opts.source ? ['Source'] : []), ...attrCols.map(([, label]) => label), ...(hasRepeats ? ['Earlier leads from same e-mail'] : []), ...(hasReview ? ['Reply review'] : [])]
  const head = ['When', 'Who', 'Type', 'Personal link', ...extra, ...keys]
  const line = (r: Lead) => {
    const sc = hasScore ? leadScore(opts.rules, r.answers, opts.fields) : null
    return [r.createdAt, r.who, KIND_LABEL[r.kind || 'lead-form'] || r.kind || '', r.contactId || '', ...(hasScore ? [sc!.score, BAND_LABEL[sc!.band], sc!.text] : []), ...(opts.source ? [leadSource(r.answers, r.attribution)] : []), ...attrCols.map(([k]) => r.attribution?.[k] ?? ''), ...(hasRepeats ? [r.repeatCount || 0] : []), ...(hasReview ? [r.answers[REPLY_KEY] ? REVIEW_LABEL[reviewOf(r.replyReview)] : ''] : []), ...keys.map((k) => r.answers[k] ?? '')].map(csvCell).join(',')
  }
  return [head.map(csvCell).join(','), ...rows.map(line)].join('\r\n')
}

/** Leads from this page, matched to the personal link they came from, plus where each lead is delivered. */
export default function LeadsTab({ pageId, published, config, onConfigChange }: {
  pageId: string; published: boolean
  /** The page config; when given, scoring rules are read from `config.qualification.rules`. */
  config?: any
  /** Receives the next page config when the form-and-scoring editor changes it. The editor shows only when this is passed with `config`. */
  onConfigChange?: (next: any) => void
}) {
  const [leads, setLeads] = useState<Lead[] | null>(null)
  const [views, setViews] = useState(0)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [band, setBand] = useState('')
  const [source, setSource] = useState('')
  const rules: Rules | undefined = Array.isArray(config?.qualification?.rules) && config.qualification.rules.length ? config.qualification.rules : undefined
  useEffect(() => {
    let live = true
    Promise.all([listPageLeads(pageId), fetchPageStats(pageId).catch(() => null)])
      .then(([rows, stats]: [Lead[], { views: number } | null]) => { if (live) { setLeads(rows); setViews(stats?.views || 0) } })
      .catch((e: Error) => { if (live) setError(e.message) })
    return () => { live = false }
  }, [pageId])

  const qFields = useMemo(() => (Array.isArray(config?.qualification?.fields) ? config.qualification.fields : []) as { key?: string; label?: string }[], [config])
  const enriched = useMemo(() => (leads || []).map((r) => ({ ...r, src: leadSource(r.answers, r.attribution), sc: leadScore(rules, r.answers, qFields) })), [leads, rules, qFields])
  const sources = useMemo(() => Array.from(new Set(enriched.map((r) => r.src))).sort(), [enriched])
  const shown = useMemo(() => enriched.filter((r) => (!query.trim() || `${r.who} ${Object.values(r.answers).join(' ')}`.toLowerCase().includes(query.trim().toLowerCase())) && (!band || r.sc?.band === band) && (!source || r.src === source)), [enriched, query, band, source])
  const cols = useMemo(() => Array.from(new Set(shown.flatMap((r) => Object.keys(r.answers)))).filter((k) => !ATTRIBUTION_KEY.test(k)).slice(0, 8), [shown])
  const download = () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([leadsCsv(leads || [], { rules, source: true, fields: qFields })], { type: 'text/csv' })); a.download = `leads-${pageId}.csv`; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  if (error) return <div className={ui.error}>{error}</div>
  if (!leads) return <div className="text-xs text-white/40">Loading…</div>
  const personal = leads.filter((l) => l.contactId).length
  const byKind = (k: string) => leads.filter((l) => (l.kind || 'lead-form') === k).length
  const kpis: [string, string | number][] = [['Leads', leads.length], ['Lead Generator', byKind('lead-form')], ['List Builder', byKind('list-builder')], ['Personalizer', byKind('personalizer')], ['From personal links', personal], ['Of viewers signed up', views ? `${Math.min(100, Math.round((leads.length / views) * 100))}%` : '–']]
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 grid-cols-2 md:grid-cols-6">
        {kpis.map(([k, v]) => <div key={k} className={ui.card}><div className={ui.label}>{k}</div><div className="text-2xl font-black text-white mt-1">{v}</div></div>)}
      </div>
      {!published ? <p className="text-xs text-white/40">Publish the page to start collecting leads.</p> : null}
      <section className={`${ui.panel} flex flex-col gap-3`}>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="flex-1 text-sm font-extrabold uppercase tracking-wide text-white">Leads from this page</h3>
          <input className={`${ui.input} max-w-[12rem]`} placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search leads" />
          {rules ? (
            <select className={`${ui.input} max-w-[10rem]`} aria-label="Filter by match" value={band} onChange={(e) => setBand(e.target.value)}>
              <option value="">All matches</option>
              {Object.entries(BAND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          ) : null}
          <select className={`${ui.input} max-w-[12rem]`} aria-label="Filter by source" value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">All sources</option>
            {sources.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
          <button type="button" className={ui.ghost} disabled={!leads.length} onClick={download} aria-label="Download CSV" title="Download this page's leads as a CSV file"><Download size={13} /> Download CSV</button>
        </div>
        {rules ? <p className="text-[11px] text-white/40">{SCORE_NOTE} Hover a score to see why.</p> : null}
        {!shown.length ? <p className="text-sm text-white/40">{leads.length ? 'No leads match.' : 'No leads yet. Form answers appear here, matched to the personal link they came from.'}</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left text-white/80">
              <thead><tr className="text-[11px] uppercase tracking-wide text-white/40"><th className="px-2 py-1">When</th><th className="px-2 py-1">Who</th><th className="px-2 py-1">Type</th>{rules ? <th className="px-2 py-1">Match score</th> : null}<th className="px-2 py-1">Source</th>{cols.map((c) => <th key={c} className="px-2 py-1 whitespace-nowrap">{c}</th>)}</tr></thead>
              <tbody>{shown.map((r) => (
                <tr key={r.id} className="border-t border-white/5">
                  <td className="px-2 py-1 whitespace-nowrap text-white/40">{new Date(r.createdAt).toLocaleString()}</td>
                  <td className="px-2 py-1 whitespace-nowrap">{r.who}</td>
                  <td className="px-2 py-1 whitespace-nowrap text-white/50">{KIND_LABEL[r.kind || 'lead-form'] || r.kind}</td>
                  {rules ? (
                    <td className="px-2 py-1 whitespace-nowrap">
                      <span title={r.sc ? `${r.sc.text}. ${SCORE_NOTE}` : ''}>{r.sc ? `${r.sc.score} · ${BAND_LABEL[r.sc.band]}` : '–'}</span>
                      {r.sc ? <span className="sr-only">{r.sc.text}</span> : null}
                    </td>
                  ) : null}
                  <td className="px-2 py-1 whitespace-nowrap text-white/50">
                    {attributionPairs(r.attribution).length ? (
                      <details>
                        <summary className="cursor-pointer">{r.src}</summary>
                        <dl className="mt-1 text-[11px] text-white/60" aria-label="Where this lead came from">
                          {attributionPairs(r.attribution).map(([label, value]) => <div key={label} className="flex gap-2"><dt className="text-white/40">{label}</dt><dd>{value}</dd></div>)}
                        </dl>
                      </details>
                    ) : r.src}
                    {r.repeatCount ? <span className="block text-[11px] text-white/40">Same e-mail sent {r.repeatCount} time{r.repeatCount === 1 ? '' : 's'} before</span> : null}
                  </td>
                  {cols.map((c) => <td key={c} className="px-2 py-1">{c === REPLY_KEY && isReplyPathOf(pageId, r.answers[c]) ? <ReplyPlayer who={[r.answers.name, r.who].filter(Boolean).join(', ')} pageId={pageId} leadId={r.id} path={r.answers[c]} review={reviewOf(r.replyReview)} onReview={(next) => setLeads((cur) => (cur ? cur.map((x) => (x.id === r.id ? { ...x, replyReview: next } : x)) : cur))} /> : (r.answers[c] ?? '')}</td>)}
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
      {config && onConfigChange ? <QualificationPanel form={config.qualification || {}} onChange={(next) => onConfigChange({ ...config, qualification: next })} /> : null}
      <DeliveryCard pageId={pageId} />
    </div>
  )
}

const REVIEW_STYLE: Record<string, string> = { pending: 'bg-white/10 text-white/80', approved: 'bg-emerald-500/20 text-emerald-200', rejected: 'bg-red-500/20 text-red-200' }

/**
 * One stored video reply: Play, plus the owner's review (Approve / Reject / Undo) with a state badge. The link is asked for only
 * when the owner presses Play and lasts ten minutes. A rejected reply stays listed and playable, only dimmed.
 */
function ReplyPlayer({ who, pageId, leadId, path, review, onReview }: { who: string; pageId: string; leadId: string; path: string; review: 'pending' | 'approved' | 'rejected'; onReview: (next: 'pending' | 'approved' | 'rejected') => void }) {
  const [state, setState] = useState<{ url: string; error: string; busy: boolean }>({ url: '', error: '', busy: false })
  const [rev, setRev] = useState<{ busy: boolean; error: string }>({ busy: false, error: '' })
  const load = () => {
    setState({ url: '', error: '', busy: true })
    fetchReplyUrl(pageId, path).then((url: string) => setState({ url, error: '', busy: false })).catch((e: Error) => setState({ url: '', error: e.message || 'Could not load the video', busy: false }))
  }
  const set = (next: 'pending' | 'approved' | 'rejected') => {
    setRev({ busy: true, error: '' })
    reviewReply(pageId, leadId, next).then((r: { review?: string }) => { onReview(reviewOf(r?.review ?? next)); setRev({ busy: false, error: '' }) }).catch((e: Error) => setRev({ busy: false, error: e.message || 'Could not save the review' }))
  }
  const videoRef = useRef<HTMLVideoElement>(null)
  // The Play button is replaced by the video, so keyboard focus would be lost: move it to the video once the link has loaded.
  useEffect(() => { if (state.url) videoRef.current?.focus() }, [state.url])
  const name = (who || '').trim() || 'this lead'
  const suffix = review === 'pending' ? '' : ` (${REVIEW_LABEL[review].toLowerCase()})`
  return (
    <span className="inline-flex flex-col gap-1" data-review={review}>
      {/* A rejected reply is dimmed here only (the player), never the badge or buttons, so their text keeps its contrast. */}
      <span className={`inline-flex ${review === 'rejected' ? 'opacity-60' : ''}`} data-testid="reply-player">
        {state.url
          ? <video ref={videoRef} tabIndex={-1} className="max-w-[220px] rounded" src={state.url} controls playsInline preload="metadata" aria-label={`Video reply from ${name}${suffix}`} onError={() => setState({ url: '', error: 'The link expired. Press Play again.', busy: false })} />
          : <button type="button" className={ui.ghost} disabled={state.busy} onClick={load} aria-label={`Play video reply from ${name}`}>{state.busy ? 'Loading…' : 'Play video reply'}</button>}
      </span>
      {state.error ? <span role="alert" className="text-[11px] text-red-300">{state.error}</span> : null}
      <span className="flex flex-wrap items-center gap-1" role="group" aria-label={`Review video reply from ${name}`}>
        <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${REVIEW_STYLE[review]}`} data-testid="reply-review-badge">{REVIEW_LABEL[review]}</span>
        {review === 'pending' ? (
          <>
            <button type="button" className={ui.ghost} disabled={rev.busy} onClick={() => set('approved')} aria-label={`Approve video reply from ${name}`}>Approve</button>
            <button type="button" className={ui.ghost} disabled={rev.busy} onClick={() => set('rejected')} aria-label={`Reject video reply from ${name}`}>Reject</button>
          </>
        ) : <button type="button" className={ui.ghost} disabled={rev.busy} onClick={() => set('pending')} aria-label={`Undo: mark video reply from ${name} pending again`}>Undo</button>}
        {rev.busy ? <span className="text-[11px] text-white/50" role="status">Saving…</span> : null}
      </span>
      {rev.error ? <span role="alert" className="text-[11px] text-red-300">{rev.error}</span> : null}
    </span>
  )
}

function DeliveryCard({ pageId }: { pageId: string }) {
  const [s, setS] = useState<Settings | null>(null)
  const [status, setStatus] = useState('')
  const [log, setLog] = useState<DeliveryRow[]>([])
  const [logError, setLogError] = useState('')
  const loadLog = useCallback(() => { fetchDeliveryLog(pageId).then((v: DeliveryRow[]) => { setLog(Array.isArray(v) ? v : []); setLogError('') }).catch((e: Error) => setLogError(e.message)) }, [pageId])
  useEffect(() => { let live = true; getFormSettings(pageId).then((v: Settings) => { if (live) { setS(v); if (v) loadLog() } }).catch((e: Error) => { if (live) setStatus(e.message) }); return () => { live = false } }, [pageId, loadLog])
  const set = useCallback((k: keyof Settings, v: string | boolean) => setS((cur) => (cur ? { ...cur, [k]: v } : cur)), [])
  if (!s) return <div className="text-xs text-white/40">{status || 'Loading delivery settings…'}</div>
  const text = (k: keyof Settings, label: string, type = 'text', placeholder = '') => (
    <label className="flex flex-col gap-1"><span className={ui.label}>{label}</span><input className={ui.input} type={type} placeholder={placeholder} value={String(s[k] ?? '')} onChange={(e) => set(k, e.target.value)} data-key={k} /></label>
  )
  const check = (k: keyof Settings, label: string) => (<label className="flex items-center gap-2 text-sm text-white"><input type="checkbox" checked={!!s[k]} onChange={(e) => set(k, e.target.checked)} data-key={k} />{label}</label>)
  const save = async () => { try { setS(await saveFormSettings(pageId, s)); setStatus('Saved.'); loadLog() } catch (e) { setStatus((e as Error).message) } }
  const testEmail = async () => {
    setStatus('Sending a test e-mail to your account address…')
    try {
      const r: { ok: boolean; error: string | null } = await testOwnerEmailAlert(pageId)
      setStatus(r.ok ? 'Test e-mail sent to your account address.' : `Test e-mail not sent: ${r.error || 'unknown error'}`)
    } catch (e) { setStatus((e as Error).message) }
    loadLog()
  }
  const test = async () => {
    setStatus('Sending a test…')
    try {
      const r: { host: string; ok: boolean; status: number | null; error: string | null }[] = await testFormWebhooks(pageId)
      setStatus(r.map((x) => (x.ok ? `✓ ${x.host}` : `✗ ${x.host} (${x.error || `HTTP ${x.status}`})`)).join(' · '))
    } catch (e) { setStatus((e as Error).message) }
  }
  return (
    <Disclosure title="Where leads go">
      <div className="flex flex-col gap-3">
        <p className="text-xs text-white/40">Every lead is saved here first. Webhooks run after it is saved, signed and retried. Addresses are private to you and never appear on the public page.</p>
        {check('webhookEnabled', 'Send each lead to a webhook')}
        {text('webhook', 'Webhook address (https)', 'url', 'https://hooks.example.com/…')}
        {text('webhook2', 'Webhook address 2 (optional)', 'url')}
        {text('webhook3', 'Webhook address 3 (optional)', 'url')}
        {check('emailOwner', 'Email me new leads')}
        <p className="text-[11px] text-white/50">Off by default. Sent only to your account's verified e-mail address (it cannot be changed here), with the lead's answers, at most 20 per hour for this page. Save, then use "Send test e-mail" to check it.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={ui.primary} onClick={() => void save()}>Save</button>
          <button type="button" className={ui.ghost} onClick={() => void test()}>Test webhook</button>
          <button type="button" className={ui.ghost} onClick={() => void testEmail()}>Send test e-mail</button>
        </div>
        {status ? <p className="text-xs text-white/60" role="status">{status}</p> : null}
        <div className="flex flex-col gap-1" aria-label="Recent deliveries">
          <span className={ui.label}>Recent deliveries</span>
          {logError ? <span role="alert" className="text-[11px] text-red-300">{logError}</span> : null}
          {!log.length && !logError ? <span className="text-[11px] text-white/40">Nothing sent yet.</span> : null}
          <ul className="flex flex-col gap-0.5 text-[11px]">
            {log.map((d) => (
              <li key={`${d.id}-${d.host}`} className={d.ok ? 'text-white/60' : 'text-red-300'} data-ok={d.ok}>
                {d.ok ? '✓' : '✗'} {d.channel === 'email' ? 'E-mail alert' : `Webhook ${d.host}`} · {new Date(d.at).toLocaleString()}{d.ok ? '' : ` · ${d.error || `HTTP ${d.status}`}`}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-[11px] text-white/50">Kit / MailerLite list delivery is not available here, only in pages managed in the timeline editor app. Webhooks and the e-mail alert to yourself are.</p>
      </div>
    </Disclosure>
  )
}
