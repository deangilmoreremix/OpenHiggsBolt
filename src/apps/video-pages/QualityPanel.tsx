/* eslint-disable @typescript-eslint/no-explicit-any */
'use client'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Info, RefreshCw, XCircle, ImageDown, Gauge } from 'lucide-react'
import { checkPage, auditDocument, mergeReports, criticalIssues } from '@/src/lib/landingPages/enhance/qualityGate.js'
import { probeAll, optimiseImage, measureDiagnostics, observeVitals, compareDiagnostics } from '@/src/lib/landingPages/enhance/performance.js'
import { withMeasurements } from '@/src/lib/landingPages/enhance/assetIntel.js'
import { ui } from './ui'

export type QualityIssue = { severity: 'critical' | 'warning' | 'info'; rule: string; message: string; group?: 'seo' | 'conversion'; fix?: string; componentId?: string; prop?: string; selector?: string }
export type QualityReport = { issues: QualityIssue[]; critical?: QualityIssue[]; warnings?: QualityIssue[]; ok?: boolean }

/** Plain-language "what to do" for each rule. */
export const FIX_HINTS: Record<string, string> = {
  'empty-page': 'Add at least one section from the Design tab.',
  'broken-token': 'Open the section and fix or remove the {{ }} placeholder.',
  'rejected-asset': 'Replace or remove the picture you rejected.',
  'unreviewed-rights': 'Confirm you own or are licensed to use it, or swap it for your own.',
  'sample-content': 'Replace the made-up names, numbers or quotes with your own.',
  'form-consent': 'Add a short privacy line under the form.',
  'multiple-main-headings': 'Keep a single Hero section.',
  'horizontal-overflow': 'Shorten long words or shrink wide images so nothing scrolls sideways.',
  'element-overflow': 'Make that section narrower or let it wrap on small screens.',
  'img-alt-missing': 'Describe the picture in its alt text.',
  'multiple-h1': 'Use one main heading and make the others smaller headings.',
  'heading-skip': 'Use heading levels in order (1, 2, 3).',
  'insecure-asset': 'Use the https version of the link, or upload the file again so it gets a secure link.',
  'text-contrast': 'Pick a darker text or lighter background colour.',
  'low-resolution': 'Use a bigger version of the picture (at least 640 pixels wide for most uses).',
  'duplicate-picture': 'Keep one of the two pictures, or swap one for a different picture.',
  'positive-tabindex': 'Remove the tabindex number, or set it to 0.',
  'not-keyboard-reachable': 'Use a real button or link so keyboard users can reach it.',
  'focus-outline-removed': 'Keep the focus outline, or give a clear replacement such as a border or glow.',
  'video-no-controls': 'Turn on the video controls.',
  'iframe-title': 'Give the embedded frame a short title that says what it is.',
  'anchor-missing': 'Point the link at a section that exists, or remove it.',
  'form-no-submit': 'Add a send button to the form.',
  'choice-group-unnamed': 'Wrap the choices in a group with a visible question as its name.',
  'reduced-motion-missing': 'Add a prefers-reduced-motion rule that switches the animation off.',
  'text-clipped': 'Make the box taller or wider, or shorten the text.',
  'moving-content': 'Replace scrolling or blinking text with static text.',
  'autoplay-with-sound': 'Start the video muted, or add controls.',
  'placeholder-only-label': 'Add a visible label above the box.',
  'autocomplete-missing': 'Add an autocomplete hint such as email, tel or name.',
  'required-not-shown': 'Add a star or the word “required” to the label.',
  'blank-no-noopener': 'Add rel="noopener" to links that open a new tab.',
  'no-accessible-name': 'Give the link or button visible text or an aria-label.',
  'form-label': 'Add a label for the form box.',
  'img-broken': 'Replace the picture or upload it again.',
}

const rank = { critical: 0, warning: 1, info: 2 } as const

/** Pure summary used by the quality panel and by the parent's pre-publish checklist. Only critical issues block. */
export function qualitySummary(report: QualityReport | null | undefined) {
  const issues = report?.issues || []
  const critical = criticalIssues(issues) as QualityIssue[]
  const warnings = issues.filter((i) => i.severity === 'warning')
  const info = issues.filter((i) => i.severity === 'info')
  const blocking = critical.length > 0
  const text = blocking
    ? `${critical.length} problem${critical.length === 1 ? '' : 's'} to fix before publishing`
    : warnings.length ? `Ready to publish, with ${warnings.length} suggestion${warnings.length === 1 ? '' : 's'}` : 'All checks passed'
  return { total: issues.length, critical, warnings, info, blocking, canPublish: !blocking, text }
}

/** Run the data checks (and the rendered-page audit when a preview document is available). */
export function runQuality({ data, page, templateId, imports, profile, doc }: { data: any; page: any; templateId: string; imports?: any[]; profile?: any; doc?: Document | null }): QualityReport {
  const base = checkPage({ puck: data, page: page || {}, templateId, imports: imports || [], profile: profile || null })
  if (!doc) return base
  try { return mergeReports(base, auditDocument(doc, doc.defaultView || undefined)) } catch { return base }
}

/** Hook form for a parent that wants the live report/summary without rendering the panel. */
export function useQuality(opts: { getData: () => any; page: any; templateId: string; imports?: any[]; profile?: any; previewDocument?: () => Document | null }) {
  const [report, setReport] = useState<QualityReport | null>(null)
  const ref = useRef(opts); ref.current = opts
  const run = useCallback(() => {
    const o = ref.current
    const r = runQuality({ data: o.getData(), page: o.page, templateId: o.templateId, imports: withMeasurements(o.imports), profile: o.profile, doc: o.previewDocument?.() })
    setReport(r); return r
  }, [])
  return { report, run, summary: qualitySummary(report) }
}

const IMG_KEY = /(image|img|photo|picture|poster|logo|avatar|thumb|cover|background|src)/i
const VID_KEY = /video/i
/** http(s) picture/video URLs found on the page. http ones are kept so the panel can report them as not secure. */
export function collectAssets(data: any, page: any = {}) {
  const found = new Map<string, 'image' | 'video'>()
  const add = (url: any, type: 'image' | 'video') => { if (typeof url === 'string' && /^https?:\/\//i.test(url) && !found.has(url)) found.set(url, type) }
  add(page?.video_url, 'video'); add(page?.poster_url, 'image')
  const walk = (v: any, key = '', depth = 0) => {
    if (depth > 8 || v == null) return
    if (typeof v === 'string') {
      if (/\.(mp4|webm|mov)(\?|#|$)/i.test(v) || VID_KEY.test(key)) add(v, 'video')
      else if (IMG_KEY.test(key) || /\.(png|jpe?g|gif|webp|avif|svg)(\?|#|$)/i.test(v)) add(v, 'image')
      return
    }
    if (Array.isArray(v)) { v.forEach((x) => walk(x, key, depth + 1)); return }
    if (typeof v === 'object') Object.entries(v).forEach(([k, x]) => walk(x, k, depth + 1))
  }
  walk(data)
  return [...found].map(([url, type]) => ({ url, type }))
}

const kb = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)
const SEV = {
  critical: { label: 'Must fix', Icon: XCircle, cls: 'text-red-400' },
  warning: { label: 'Worth fixing', Icon: AlertTriangle, cls: 'text-amber-300' },
  info: { label: 'Tips', Icon: Info, cls: 'text-sky-300' },
} as const

type Props = { getData: () => any; page: any; templateId: string; imports?: any[]; profile?: any; previewDocument?: () => Document | null; onFix?: (componentId: string) => void
  /** Critical issues the server found when it refused to publish (PUBLISH_BLOCKED). Shown with the page's own results, with the same fix links. */
  serverIssues?: QualityIssue[]
  /** Called when the owner runs the checks again, so the parent can drop the server's list. */
  onRecheck?: () => void
}

/** The page's own results plus any server-reported issues that the local check did not already list (same rule and message). */
export function mergeServerIssues(report: QualityReport | null, serverIssues: QualityIssue[] = []): QualityReport | null {
  if (!serverIssues.length) return report
  const base = report?.issues || []
  const seen = new Set(base.map((i) => `${i.rule}|${i.message}`))
  const extra = serverIssues.filter((i) => !seen.has(`${i.rule}|${i.message}`)).map((i) => ({ ...i, severity: 'critical' as const }))
  return { ...(report || {}), issues: [...base, ...extra] }
}

export default function QualityPanel({ getData, page, templateId, imports, profile, previewDocument, onFix, serverIssues, onRecheck }: Props) {
  const { report: localReport, run } = useQuality({ getData, page, templateId, imports, profile, previewDocument })
  const report = useMemo(() => mergeServerIssues(localReport, serverIssues), [localReport, serverIssues])
  const summary = qualitySummary(report)
  const [broken, setBroken] = useState<{ url: string; status: string }[] | null>(null)
  const [probing, setProbing] = useState(false)
  const [opt, setOpt] = useState<any>(null)
  const [diag, setDiag] = useState<any>(null)
  const [prevDiag, setPrevDiag] = useState<any>(null)   // the measurement before the latest one, to show what changed
  // Watch LCP, layout shift and interactions from the moment the panel opens (buffered, so earlier ones count) with the browser's own PerformanceObserver.
  const vitals = useRef<ReturnType<typeof observeVitals> | null>(null)
  useEffect(() => { vitals.current = observeVitals(); return () => vitals.current?.stop() }, [])
  const measure = () => {
    const d = measureDiagnostics(); const v = vitals.current?.snapshot()
    const lcp = v?.lcp ?? d.lcp; const cls = v?.cls ?? d.cls
    const limitations: string[] = (d.limitations || []).filter((l: string) => !(lcp != null && /Largest-paint/.test(l)) && !(cls != null && /Layout-shift/.test(l)))
    if (v && v.inp == null) limitations.push(v.unsupported.includes('event') ? 'Interaction timing (INP) is not reported by this browser.' : 'Interaction timing (INP) appears after you click or type on the page.')
    setPrevDiag(diag)
    setDiag({ ...d, lcp, cls, inp: v?.inp ?? null, ratings: v?.ratings || {}, limitations })
  }
  // Only measured values that really moved between the two runs (nothing is guessed when a run lacks a number).
  const DIFF_LABEL: Record<string, string> = { load: 'Page load (ms)', fcp: 'First paint (ms)', lcp: 'Largest paint (ms)', cls: 'Layout shift', bytes: 'Bytes transferred' }
  const changes = useMemo(() => (prevDiag && diag ? Object.entries(compareDiagnostics(prevDiag, diag) as Record<string, { before: number | null; after: number | null; delta: number | null }>).filter(([, c]) => c.delta != null && c.delta !== 0) : []), [prevDiag, diag])

  const check = useCallback(async () => {
    run()
    const assets = collectAssets(getData(), page)
    if (!assets.length) { setBroken([]); return }
    setProbing(true)
    try {
      const res = await probeAll(assets, { limit: 4 })
      setBroken(assets.filter((a) => res[a.url] && !res[a.url].ok).map((a) => ({ url: a.url, status: res[a.url].status })))
    } finally { setProbing(false) }
  }, [run, getData, page])
  useEffect(() => { void check() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const pick = async (file?: File | null) => {
    if (!file) return
    setOpt({ busy: true, name: file.name })
    const r = await optimiseImage(file)
    if (r.changed && r.blob) setOpt({ name: file.name, before: file.size, after: r.blob.size, url: URL.createObjectURL(r.blob), type: r.type, width: r.width, height: r.height })
    else setOpt({ name: file.name, before: file.size, unchanged: r.reason })
  }
  useEffect(() => () => { if (opt?.url) URL.revokeObjectURL(opt.url) }, [opt?.url])

  const groups = useMemo(() => (['critical', 'warning', 'info'] as const).map((sev) => ({ sev, items: (report?.issues || []).filter((i) => i.severity === sev).sort((a, b) => rank[a.severity] - rank[b.severity]) })).filter((g) => g.items.length), [report])
  const diagRows: [string, string][] = []
  if (diag?.navigation) diagRows.push(['Page loaded in', `${diag.navigation.load} ms`], ['Server first byte', `${diag.navigation.ttfb} ms`])
  if (diag?.paint?.['first-contentful-paint'] != null) diagRows.push(['First content shown', `${diag.paint['first-contentful-paint']} ms`])
  const rate = (k: string) => (diag?.ratings?.[k] ? ` (${({ good: 'good', 'needs-improvement': 'could be better', poor: 'slow' } as any)[diag.ratings[k]]})` : '')
  if (diag?.lcp != null) diagRows.push(['Largest content shown', `${diag.lcp} ms${rate('lcp')}`])
  if (diag?.cls != null) diagRows.push(['Layout shift', `${diag.cls}${diag?.ratings?.cls ? ` (${({ good: 'good', 'needs-improvement': 'could be better', poor: 'poor' } as any)[diag.ratings.cls]})` : ''}`])
  if (diag?.inp != null) diagRows.push(['Slowest reaction to a click', `${diag.inp} ms${rate('inp')}`])
  if (diag?.resources?.count) diagRows.push(['Files loaded', `${diag.resources.count}${diag.resources.bytes ? ` (${kb(diag.resources.bytes)})` : ''}`])

  return (
    <section className="space-y-4" aria-label="Page quality">
      <div className="flex items-center justify-between gap-2">
        <div role="status" aria-live="polite" className={summary.blocking ? 'flex items-center gap-2 text-sm font-bold text-red-400' : 'flex items-center gap-2 text-sm font-bold text-emerald-300'}>
          {report ? (summary.blocking ? <XCircle size={16} aria-hidden /> : <CheckCircle2 size={16} aria-hidden />) : null}
          <span data-testid="quality-summary">{report ? summary.text : 'Checking…'}</span>
        </div>
        <button type="button" className={ui.ghost} onClick={() => { onRecheck?.(); void check() }} disabled={probing}><RefreshCw size={14} aria-hidden />Check again</button>
      </div>

      {serverIssues?.length ? <p role="alert" className="text-xs text-red-400" data-testid="server-blocked">Publishing was stopped because of the problems marked "Must fix" below. Fix them, then publish again. The page stays unpublished until then.</p> : null}

      {groups.map(({ sev, items }) => {
        const { label, Icon, cls } = SEV[sev]
        return (
          <div key={sev} className={ui.panel} data-severity={sev}>
            <h3 className={`${ui.label} flex items-center gap-1.5`}><Icon size={13} className={cls} aria-hidden />{label} ({items.length})</h3>
            <ul className="mt-2 space-y-2">
              {items.map((i, n) => (
                <li key={`${i.rule}-${n}`} className="text-[13px] text-white/80">
                  <p>{i.group && <span className="mr-1.5 rounded border border-white/20 px-1 text-[10px] uppercase text-white/60" data-testid="rule-group">{i.group === 'seo' ? 'SEO' : 'Conversion'}</span>}{i.message}</p>
                  {(FIX_HINTS[i.rule] || i.fix) && <p className="text-white/50 text-xs">How to fix: {FIX_HINTS[i.rule] || i.fix}</p>}
                  {i.componentId && onFix && <button type="button" className="text-xs text-primary underline" onClick={() => onFix(i.componentId!)}>Go to section</button>}
                </li>
              ))}
            </ul>
          </div>
        )
      })}

      <div className={ui.panel}>
        <h3 className={ui.label}>Pictures and videos</h3>
        {probing && <p className="text-xs text-white/50 mt-2">Checking that each file loads…</p>}
        {!probing && broken && !broken.length && <p className="text-xs text-emerald-300 mt-2">Every picture and video loads.</p>}
        {!probing && broken && broken.length > 0 && (
          <ul className="mt-2 space-y-1" data-testid="broken-assets">
            {broken.map((b) => <li key={b.url} className="text-xs text-red-400 break-all">{b.status === 'blocked' ? 'Not a secure (https) link' : b.status === 'timeout' ? 'Took too long to load' : 'Does not load'}: {b.url}{b.status === 'blocked' && <span className="block text-white/50">How to fix: {FIX_HINTS['insecure-asset']}</span>}</li>)}
          </ul>
        )}
      </div>

      <div className={ui.panel}>
        <h3 className={`${ui.label} flex items-center gap-1.5`}><ImageDown size={13} aria-hidden />Make a picture smaller</h3>
        <p className="text-xs text-white/50 mt-1">Pick a picture from your computer. Nothing changes until you download the smaller copy and upload it yourself.</p>
        <label className={`${ui.ghost} mt-2 cursor-pointer`}>
          <span>Optimise image</span>
          <input type="file" accept="image/*" className="sr-only" aria-label="Optimise image" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        {opt?.busy && <p className="text-xs text-white/50 mt-2">Working…</p>}
        {opt && !opt.busy && (
          <div className="mt-2 text-xs text-white/80" data-testid="optimise-result">
            {opt.url ? (<>
              <p>{opt.name}: {kb(opt.before)} to {kb(opt.after)} ({opt.width}×{opt.height})</p>
              <a className="text-primary underline" href={opt.url} download={opt.name.replace(/\.[^.]+$/, '') + (opt.type === 'image/webp' ? '.webp' : opt.type === 'image/png' ? '.png' : '.jpg')}>Download smaller copy</a>
            </>) : <p>{opt.name}: kept as is ({opt.unchanged === 'not-smaller' ? 'it is already small' : opt.unchanged === 'cors' ? 'the browser could not read it' : 'could not be improved here'}).</p>}
          </div>
        )}
      </div>

      <div className={ui.panel}>
        <h3 className={`${ui.label} flex items-center gap-1.5`}><Gauge size={13} aria-hidden />Speed measured in this browser</h3>
        <button type="button" className={`${ui.ghost} mt-2`} onClick={measure}>Measure</button>
        {diag && (
          <div className="mt-2" data-testid="diagnostics">
            {diagRows.length > 0 && <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-white/80">{diagRows.map(([k, v]) => <React.Fragment key={k}><dt className="text-white/50">{k}</dt><dd>{v}</dd></React.Fragment>)}</dl>}
            {changes.length > 0 && <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-white/80" data-testid="diagnostics-changes" aria-label="Changes since the last measurement">{changes.map(([k, c]) => <React.Fragment key={k}><dt className="text-white/50">{DIFF_LABEL[k] || k} (since last time)</dt><dd>{c.before} to {c.after} ({c.delta! > 0 ? '+' : ''}{c.delta})</dd></React.Fragment>)}</dl>}
            {diag.limitations?.length > 0 && <ul className="mt-2 text-[11px] text-white/40 list-disc pl-4">{diag.limitations.map((l: string) => <li key={l}>{l}</li>)}</ul>}
            <p className="mt-1 text-[11px] text-white/40">These numbers describe the editor page on your device and connection, not what every visitor will see.</p>
          </div>
        )}
      </div>
    </section>
  )
}
