'use client'

import { useId, useMemo } from 'react'
import {
  abReport, biggestDropOff, playerReport, performanceSummary, cueReport, ctaPerformance, cuesInPuck, deviceReport, formFieldAbandonment, formFieldReport, formReport, funnel, mergeIntervals, recommendations, retentionCurve, scrollDepth, sourceReport,
} from '@/src/lib/landingPages/enhance/analyticsModel.js'
import { ui } from './ui'

export type PageStats = { views: number; plays: number; completes: number; ctaClicks: number; leads: number; uniqueContacts?: number; likes?: number }
/** One interaction row: { eventId, session, kind, ts, componentId?, revision?, variant?, device?, source?, from?, to? } (`watch` rows carry the seconds watched as from/to). */
export type InteractionRow = { eventId?: string; session: string; kind: string; ts: number; [k: string]: unknown }

export const TOTALS_NOTE = 'These are totals, not counts of different visitors. One person who watches twice counts twice. Per-visitor funnels appear once detailed visit events are collected.'
export const NO_EVENTS_NOTE = 'Detailed visit events are not collected yet, so retention, form, scroll, device and source reports are not shown. Nothing here is estimated.'
const pct = (v: number | null | undefined) => (v === null || v === undefined ? '–' : `${v}%`)
const rate = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 1000) / 10 : null)

/** Totals-only funnel. Each step is shown against the number of views, never as a share of the previous step, because totals can overlap. */
export function totalsFunnel(stats: PageStats) {
  const steps: [string, number][] = [['Views', stats.views], ['Plays', stats.plays], ['Completed plays', stats.completes], ['Button clicks', stats.ctaClicks], ['Leads', stats.leads]]
  return steps.map(([label, count]) => ({ label, count, perHundredViews: rate(count, stats.views) === null ? null : Math.round((count / stats.views) * 1000) / 10 }))
}

/** Seconds watched per session, from `watch` rows with from/to seconds. Sessions with no valid interval are left out. */
export function intervalsBySession(rows: InteractionRow[]) {
  const m = new Map<string, { from: number; to: number }[]>()
  rows.forEach((r) => {
    const from = Number(r.from); const to = Number(r.to)
    if (r.kind !== 'watch' || !Number.isFinite(from) || !Number.isFinite(to) || to <= from) return
    if (!m.has(r.session)) m.set(r.session, [])
    m.get(r.session)!.push({ from, to })
  })
  return [...m.values()].map((l) => mergeIntervals(l) as { from: number; to: number }[])
}

function DataTable({ caption, head, rows }: { caption: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="text-xs text-left text-white/80 w-full">
      <caption className="sr-only">{caption}</caption>
      <thead><tr className="text-[11px] uppercase tracking-wide text-white/40">{head.map((h) => <th key={h} scope="col" className="px-2 py-1">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-white/5">{r.map((c, j) => (j === 0 ? <th key={j} scope="row" className="px-2 py-1 font-normal">{c}</th> : <td key={j} className="px-2 py-1">{c}</td>))}</tr>)}</tbody>
    </table>
  )
}

/** Horizontal bars with the value written at the end of each bar, so nothing depends on colour. */
function Bars({ title, desc, rows }: { title: string; desc: string; rows: { label: string; value: number; text: string }[] }) {
  const id = useId()
  const max = Math.max(1, ...rows.map((r) => r.value))
  const h = 26
  return (
    <div className="overflow-x-auto custom-scrollbar">
    <svg role="img" aria-labelledby={`${id}t ${id}d`} viewBox={`0 0 560 ${rows.length * h + 6}`} className="w-full min-w-[30rem] max-w-xl">
      <title id={`${id}t`}>{title}</title>
      <desc id={`${id}d`}>{desc}</desc>
      {rows.map((r, i) => (
        <g key={r.label} transform={`translate(0 ${i * h + 3})`}>
          <text x="0" y="15" fontSize="11" fill="currentColor" className="text-white/70">{r.label}</text>
          <rect x="130" y="3" width={Math.max(2, (r.value / max) * 240)} height="16" rx="3" fill="currentColor" className="text-primary" />
          <text x={130 + Math.max(2, (r.value / max) * 240) + 6} y="15" fontSize="11" fill="currentColor" className="text-white/80">{r.text}</text>
        </g>
      ))}
    </svg>
    </div>
  )
}

/** Retention line chart: axes are labelled, every point has a marker, and the same numbers are in the table below it. */
export function RetentionChart({ points }: { points: { from: number; to: number; sessions: number; percent: number | null }[] }) {
  const id = useId()
  const W = 480; const H = 220; const L = 44; const R = 12; const T = 12; const B = 40
  const end = points[points.length - 1]?.to || 1
  const x = (s: number) => L + (s / end) * (W - L - R)
  const y = (p: number) => T + (1 - p / 100) * (H - T - B)
  const mid = (p: { from: number; to: number }) => (p.from + p.to) / 2
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(mid(p)).toFixed(1)} ${y(p.percent ?? 0).toFixed(1)}`).join(' ')
  return (
    <svg role="img" aria-labelledby={`${id}t ${id}d`} viewBox={`0 0 ${W} ${H}`} className="w-full max-w-xl">
      <title id={`${id}t`}>Video retention</title>
      <desc id={`${id}d`}>Share of viewers who watched each part of the video, from {points[0]?.from ?? 0} to {end} seconds. The same numbers are in the table below.</desc>
      {[0, 25, 50, 75, 100].map((p) => (
        <g key={p}>
          <line x1={L} x2={W - R} y1={y(p)} y2={y(p)} stroke="currentColor" strokeOpacity="0.15" />
          <text x={L - 6} y={y(p) + 4} fontSize="10" textAnchor="end" fill="currentColor" className="text-white/60">{p}%</text>
        </g>
      ))}
      <line x1={L} x2={L} y1={T} y2={H - B} stroke="currentColor" strokeOpacity="0.4" />
      <line x1={L} x2={W - R} y1={H - B} y2={H - B} stroke="currentColor" strokeOpacity="0.4" />
      <path d={line} fill="none" stroke="currentColor" strokeWidth="2" className="text-primary" />
      {points.map((p, i) => <rect key={i} x={x(mid(p)) - 3} y={y(p.percent ?? 0) - 3} width="6" height="6" fill="currentColor" className="text-primary" />)}
      {points.filter((_, i) => i % Math.max(1, Math.ceil(points.length / 8)) === 0).map((p) => <text key={p.from} x={x(mid(p))} y={H - B + 14} fontSize="10" textAnchor="middle" fill="currentColor" className="text-white/60">{p.from}s</text>)}
      <text x={(L + W - R) / 2} y={H - 6} fontSize="11" textAnchor="middle" fill="currentColor" className="text-white/70">Time in the video (seconds)</text>
      <text x="12" y={(T + H - B) / 2} fontSize="11" textAnchor="middle" fill="currentColor" className="text-white/70" transform={`rotate(-90 12 ${(T + H - B) / 2})`}>Viewers still watching</text>
    </svg>
  )
}

const GOAL_KIND: Record<string, string> = { lead: 'lead', play: 'play', complete: 'complete', cta: 'cta_click' }

/** What the page's numbers say: a totals funnel always; the full per-visitor model when detail events exist. */
export default function InsightsPanel({ stats, events, config, duration }: { stats: PageStats; events?: InteractionRow[] | null; config?: any; duration?: number }) {
  const hasEvents = Array.isArray(events) && events.length > 0
  const rows = useMemo(() => (hasEvents ? (events as InteractionRow[]) : []), [events, hasEvents])
  const totals = useMemo(() => totalsFunnel(stats), [stats])

  const model = useMemo(() => {
    if (!hasEvents) return null
    const fun = funnel(rows)
    const sessionsWatch = intervalsBySession(rows)
    const len = duration && duration > 0 ? duration : Math.ceil(Math.max(0, ...sessionsWatch.flat().map((i) => i.to)))
    const retention = len > 0 ? retentionCurve(sessionsWatch, len, len > 120 ? 10 : 5) : { sessions: 0, points: [] }
    const forms = formReport(rows); const formFields = formFieldReport(rows); const scroll = scrollDepth(rows); const devices = deviceReport(rows)
    const cues: any[] = cueReport(rows, { cues: cuesInPuck(config?.puck) }); const fieldAbandon = formFieldAbandonment(rows)
    return { perf: performanceSummary(rows), players: playerReport(rows), fun, retention, drop: biggestDropOff(retention), forms, formFields, cues, fieldAbandon, scroll, devices, sources: sourceReport(rows), cta: ctaPerformance(rows) }
  }, [hasEvents, rows, duration, config?.puck])

  const tips = useMemo(() => {
    if (model) return recommendations({ funnelReport: model.fun, retention: model.retention, forms: model.forms, scroll: model.scroll, devices: model.devices })
    // Totals only: views stand in for visits, so only the play-rate observation can be made.
    const plays = totals[1]
    return recommendations({ funnelReport: { cohort: stats.views, steps: [{ kind: 'play', sessions: stats.plays, rateOfFirst: plays.perHundredViews ?? 0 }] }, totalsOnly: true } as any)
  }, [model, totals, stats])

  const experiments: any[] = Array.isArray(config?.experiments) ? config.experiments : []

  return (
    <section className={`${ui.panel} flex flex-col gap-5`} aria-label="Insights">
      <div>
        <h3 className="text-sm font-extrabold uppercase tracking-wide text-white">Insights</h3>
        {!hasEvents ? <p className="text-xs text-white/50 mt-1" role="note">{NO_EVENTS_NOTE}</p> : <p className="text-xs text-white/40 mt-1">Based on {model!.fun.cohort} visit{model!.fun.cohort === 1 ? '' : 's'} with detailed events.</p>}
      </div>

      <div className="flex flex-col gap-2">
        <div className={ui.label}>{hasEvents ? 'Funnel by visit' : 'Funnel (totals)'}</div>
        {!hasEvents ? (
          <>
            <p className="text-xs text-white/50" role="note">{TOTALS_NOTE}</p>
            <Bars title="Funnel totals" desc="Totals for views, plays, completed plays, button clicks and leads, each also shown per 100 views." rows={totals.map((t) => ({ label: t.label, value: t.count, text: `${t.count}${t.perHundredViews === null ? '' : ` (${t.perHundredViews} per 100 views)`}` }))} />
            <DataTable caption="Funnel totals" head={['Step', 'Total', 'Per 100 views']} rows={totals.map((t) => [t.label, t.count, t.perHundredViews === null ? '–' : t.perHundredViews])} />
          </>
        ) : (
          <>
            <Bars title="Funnel by visit" desc="Number of visits that reached each step in order." rows={model!.fun.steps.map((s: any) => ({ label: s.label, value: s.sessions, text: `${s.sessions} (${pct(s.rateOfFirst)})` }))} />
            <DataTable caption="Funnel by visit" head={['Step', 'Visits', 'Of all visits', 'Of the step before']} rows={model!.fun.steps.map((s: any) => [s.label, s.sessions, pct(s.rateOfFirst), pct(s.rateOfPrevious)])} />
          </>
        )}
      </div>

      <div className="flex flex-col gap-1" aria-label="Recommendations">
        <div className={ui.label}>What to look at</div>
        <ul className="text-xs text-white/80 list-disc pl-4">{tips.map((t: { id: string; text: string }) => <li key={t.id}>{t.text}</li>)}</ul>
      </div>

      {model ? (
        <>
          <div className="flex flex-col gap-2" aria-label="Video milestones and clicks">
            <div className={ui.label}>Video milestones and clicks</div>
            <DataTable caption="Video milestones" head={['Reached', 'Visits', 'Of visits that played']} rows={model.perf.milestones.map((m: any) => [m.percent === 100 ? 'Finished (100%)' : `${m.percent}%`, m.sessions, pct(m.rateOfPlays)])} />
            <DataTable caption="Video by player" head={['Player', 'Visits that played', 'Reached 25%', 'Reached 50%', 'Reached 75%', 'Finished']} rows={model.players.map((p: any) => [p.label, p.plays, ...(p.milestones ? p.milestones.map((m: any) => `${m.sessions} (${pct(m.rateOfPlays)})`) : ['Unavailable', 'Unavailable', 'Unavailable', 'Unavailable'])])} />
            {model.players.some((p: any) => !p.milestones) ? <p className="text-[11px] text-white/40" role="note">Unavailable: that player did not report where the video was, so progress is not measured for it (never estimated). Plays are still counted.</p> : null}
            <DataTable caption="Clicks by kind" head={['Kind', 'Clicks']} rows={[['Button clicks', model.perf.ctaClicks], ['Booking link clicks', model.perf.bookingClicks], ['Purchase link clicks', model.perf.purchaseClicks]]} />
            <p className="text-[11px] text-white/40" role="note">{model.perf.bookingsConfirmed || model.perf.purchasesConfirmed ? `Confirmed by a connected service: ${model.perf.bookingsConfirmed} booking${model.perf.bookingsConfirmed === 1 ? '' : 's'}, ${model.perf.purchasesConfirmed} purchase${model.perf.purchasesConfirmed === 1 ? '' : 's'}.` : 'Clicks on booking and purchase links show interest only. Bookings and sales are not counted until a connected calendar or checkout confirms them.'}</p>
          </div>

          <div className="flex flex-col gap-2">
            <div className={ui.label}>Video retention</div>
            {model.retention.points.length ? (
              <>
                <RetentionChart points={model.retention.points} />
                <p className="text-xs text-white/70" role="status">
                  {model.drop ? `Biggest drop-off: around ${Math.round(model.drop.at)} seconds (${model.drop.drop} points fewer viewers than the part before).` : `A biggest drop-off is named once at least 20 viewers have watched (${model.retention.sessions} so far).`}
                </p>
                <details>
                  <summary className="cursor-pointer text-xs text-white/60">Show as a table</summary>
                  <DataTable caption="Viewers still watching for each part of the video" head={['Seconds', 'Viewers', 'Share']} rows={model.retention.points.map((p: any) => [`${p.from}–${p.to}`, p.sessions, pct(p.percent)])} />
                </details>
              </>
            ) : <p className="text-xs text-white/40">No watch time recorded yet.</p>}
          </div>

          <div className="flex flex-col gap-2">
            <div className={ui.label}>Buttons</div>
            {model.cta.length ? <DataTable caption="Button performance" head={['Button', 'Page version', 'Clicks', 'Visits that clicked', 'Click rate when shown']} rows={model.cta.map((c: any) => [c.componentId, c.revision, c.clicks, c.uniqueSessions, c.shownSessions ? pct(c.clickRate) : 'not tracked'])} /> : <p className="text-xs text-white/40">No button clicks recorded.</p>}
          </div>

          <div className="flex flex-col gap-2">
            <div className={ui.label}>Form</div>
            <DataTable caption="Form completion" head={['Measure', 'Value']} rows={[['Started the form', model.forms.started], ['Sent the form', model.forms.completed], ['Started but did not send', model.forms.abandoned], ['Abandonment of those who started', pct(model.forms.abandonmentOfStarted)], ['Visitors who sent it', pct(model.forms.conversionOfViewers)]]} />
            <p className="text-[11px] text-white/40">Counts only. What people typed is never part of this report.</p>
            <div className="flex flex-col gap-2" aria-label="Where visitors stop in the form">
              <div className={ui.label}>Where visitors stop in the form</div>
              {model.formFields.forms.length ? model.formFields.forms.map((f: any, n: number) => (
                <div key={f.componentId} className="flex flex-col gap-2">
                  <p className="text-xs text-white/70">{`${model.formFields.forms.length > 1 ? `Form ${n + 1}: ` : ''}${f.started} visit${f.started === 1 ? '' : 's'} started it, ${f.sent} sent it, ${f.stopped} stopped part way.`}</p>
                  <Bars title={`How far visitors got in form ${n + 1}`} desc="Number of visits that reached each box of the form, in order." rows={f.fields.map((x: any) => ({ label: `Box ${x.field}`, value: x.reached, text: `${x.reached} (${pct(x.reachedRate)})` }))} />
                  <DataTable caption={`Where visitors stopped in form ${n + 1}`} head={['Box', 'Visits that reached it', 'Stopped here without sending']} rows={f.fields.map((x: any) => [`Box ${x.field}`, x.reached, x.stoppedHere])} />
                </div>
              )) : <p className="text-xs text-white/40">No form progress recorded yet. It shows once visitors start filling in the form.</p>}
              <p className="text-[11px] text-white/40">A box is counted when a visitor clicks or taps into it. Only the box number is kept, never what was typed.</p>
            </div>
            <div className="flex flex-col gap-2" aria-label="Last box touched before leaving the form">
              <div className={ui.label}>Last box touched before leaving</div>
              {model.fieldAbandon.forms.length ? model.fieldAbandon.forms.map((f: any, n: number) => (
                <div key={f.componentId} className="flex flex-col gap-2">
                  <p className="text-xs text-white/70">{`${model.fieldAbandon.forms.length > 1 ? `Form ${n + 1}: ` : ''}${f.visits} visit${f.visits === 1 ? '' : 's'} touched a box, ${f.sent} sent it, ${f.left} left without sending.`}</p>
                  <DataTable caption={`Last box touched before leaving form ${n + 1}`} head={['Box name', 'Visits that touched it', 'Left here without sending', 'Share of those who left']} rows={f.fields.map((x: any) => [x.field, x.touched, x.leftHere, pct(x.leftHereRate)])} />
                </div>
              )) : <p className="text-xs text-white/40" role="note">No box names recorded yet. They appear once visitors start filling in a form.</p>}
              <p className="text-[11px] text-white/40">Only the name of each box and counts are kept, never what was typed.</p>
            </div>
          </div>

          <div className="flex flex-col gap-2" aria-label="Interactive video cues">
            <div className={ui.label}>Interactive video cues</div>
            {model.cues.length ? (
              <>
                <DataTable caption="Cue click rate" head={['Cue', 'Type', 'Shown to', 'Clicked', 'Click rate when shown']} rows={model.cues.map((c: any) => [c.label ? `${c.label} (${c.id})` : c.id, c.type || 'cue', c.shown, c.clickedWhenShown, c.auto ? 'opens by itself' : c.shown ? pct(c.clickRate) : 'not tracked'])} />
                <p className="text-[11px] text-white/40">Shown to = visits where the timed button, hotspot or question appeared. Clicked = those visits that used it. Forms open on their own, so see where visitors stop in the form above.</p>
              </>
            ) : <p className="text-xs text-white/40" role="note">No timed buttons, hotspots or questions have been shown to visitors yet, so there is no click rate to report.</p>}
          </div>

          <div className="flex flex-col gap-2">
            <div className={ui.label}>Scroll depth</div>
            <Bars title="Scroll depth" desc="Share of visits that scrolled to 25, 50, 75 and 100 percent of the page." rows={model.scroll.map((s: any) => ({ label: `${s.milestone}% down`, value: s.percent ?? 0, text: `${pct(s.percent)} (${s.sessions})` }))} />
            <DataTable caption="Scroll depth" head={['Depth', 'Visits', 'Share']} rows={model.scroll.map((s: any) => [`${s.milestone}%`, s.sessions, pct(s.percent)])} />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-2">
              <div className={ui.label}>Devices</div>
              <DataTable caption="Views by device" head={['Device', 'Views']} rows={model.devices.map((d: any) => [d.name, d.sessions])} />
            </div>
            <div className="flex flex-col gap-2">
              <div className={ui.label}>Sources</div>
              <DataTable caption="Views by source" head={['Source', 'Views']} rows={model.sources.map((d: any) => [d.name, d.sessions])} />
            </div>
          </div>
        </>
      ) : null}

      {experiments.length ? (
        <div className="flex flex-col gap-3" aria-label="Experiments">
          <div className={ui.label}>A/B experiments</div>
          {experiments.map((e) => {
            if (!hasEvents) return <p key={e.id} className="text-xs text-white/50">{e.name || e.id}: results need detailed visit events, which are not collected yet.</p>
            const rep = (abReport as any)(rows, { experimentId: e.id, experiments, arms: e.arms, goal: GOAL_KIND[e.goal] || 'lead' }) as { arms: any[]; winner: string | null; note: string }
            const label = (id: string) => e.arms.find((a: any) => a.id === id)?.label || id
            const none = rep.arms.every((a: any) => a.exposures === 0)
            if (none) return <p key={e.id} className="text-xs text-white/50" role="note">{e.name || e.id}: no visitors have been given a version yet, so there are no results to show.</p>
            return (
              <div key={e.id} className="flex flex-col gap-1">
                <div className="text-xs font-bold text-white">{e.name || e.id}</div>
                <DataTable caption={`Results for ${e.name || e.id}`} head={['Variant', 'Visitors', 'Results', 'Rate', '95% range']} rows={rep.arms.map((a) => [label(a.id), a.exposures, a.conversions, pct(a.rate), a.interval.low === null ? '–' : `${a.interval.low}% to ${a.interval.high}%`])} />
                <p className="text-xs text-white/70" role="status">{rep.winner ? `Ahead: ${label(rep.winner)}. ` : ''}{rep.note}</p>
              </div>
            )
          })}
        </div>
      ) : null}
    </section>
  )
}
