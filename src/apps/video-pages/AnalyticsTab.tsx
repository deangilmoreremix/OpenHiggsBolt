'use client'

import { useEffect, useState } from 'react'
import { fetchPageInteractions, fetchPageStats } from '@/src/lib/landingPages/api.js'
import ExperimentsPanel from './ExperimentsPanel'
import HeatPanel from './HeatPanel'
import { performanceSummary } from '@/src/lib/landingPages/enhance/analyticsModel.js'
import InsightsPanel, { type InteractionRow } from './InsightsPanel'
import { ui } from './ui'
import VpTip from './VpTip'

type Stats = { views: number; plays: number; completes: number; ctaClicks: number; leads: number; uniqueContacts: number; likes: number }

export default function AnalyticsTab({ pageId, published = true, config, onExperimentsChange, fetchInteractions = fetchPageInteractions, videoSeconds }: {
  pageId: string; published?: boolean
  /** The page config; `config.experiments` switches on the A/B view. */
  config?: any
  /** When given, the A/B test editor is shown above the insights; called with the tests as edited (saved with the page). */
  onExperimentsChange?: (next: any[]) => void
  /** Loader for detailed visit events (default: the page's /interactions route). It resolves to [] when none exist or the server has no events table yet: the tab then shows totals only. */
  fetchInteractions?: (pageId: string) => Promise<InteractionRow[]>
  /** Length of the page video in seconds, for the retention chart (defaults to the longest watched time). */
  videoSeconds?: number
}) {
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState('')
  const [events, setEvents] = useState<InteractionRow[] | null>(null)
  useEffect(() => {
    let live = true
    fetchPageStats(pageId).then((s: Stats) => { if (live) setStats(s) }).catch((e: Error) => { if (live) setError(e.message) })
    return () => { live = false }
  }, [pageId])
  useEffect(() => {
    if (!fetchInteractions) return
    let live = true
    fetchInteractions(pageId).then((r) => { if (live) setEvents(Array.isArray(r) ? r : null) }).catch(() => { if (live) setEvents(null) })
    return () => { live = false }
  }, [pageId, fetchInteractions])

  if (error) return <div className={ui.error}>{error}</div>
  if (!stats) return <div className="text-xs text-white/40">Loading…</div>
  const rate = (n: number, d: number) => (d ? `${Math.round((n / d) * 1000) / 10}%` : '–')
  const pctOrDash = (v: number | null) => (v === null || v === undefined ? '–' : `${v}%`)
  // Unique visitors come from the stored visit events (one per visit session, no cookies); without them there is nothing honest to show.
  const perf = events && events.length ? performanceSummary(events) : null
  const cardTip: Record<string, any> = { 'Views': 'statViews', 'Unique visitors': 'statUnique', 'Plays': 'statPlays', 'Play rate': 'statPlayRate', 'Completed': 'statCompleted', 'Completion rate': 'statCompletion', 'Button clicks': 'statClicks', 'Booking link clicks': 'statClicks', 'Leads': 'statLeads', 'Lead conversion rate': 'statLeadRate' }
  // With detailed events the video numbers count VISITS (a reload, a replay or a second player never counts twice); without them the stored page totals are shown.
  const cards: [string, string | number][] = [
    ['Views', stats.views], ['Unique visitors', perf ? perf.uniqueVisitors : '–'],
    ['Plays', perf ? perf.videoPlays : stats.plays], ['Play rate', perf ? pctOrDash(perf.playRate) : rate(stats.plays, stats.views)],
    ['Completed', perf ? perf.completes : stats.completes], ['Completion rate', perf ? pctOrDash(perf.completionRate) : rate(stats.completes, stats.plays)],
    ['Button clicks', stats.ctaClicks], ['Booking link clicks', perf ? perf.bookingClicks : '–'], ['Leads', stats.leads], ['Lead conversion rate', rate(stats.leads, stats.views)], ['Likes', stats.likes], ['People (personal links)', stats.uniqueContacts],
  ]
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
        {cards.map(([label, value]) => (
          <div key={label} className={ui.card}>
            <div className={ui.label}>{label}{cardTip[label] ? <> <VpTip id={cardTip[label]} /></> : null}</div>
            <div className="text-2xl font-black text-white mt-1">{value}</div>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-white/40">Views count every time the page opens. Unique visitors count one per visit (no cookies, so a person returning later counts again). Plays, completed and the rates count visits, so a reload or a replay does not count twice; a video that only loads is not a play, and your own visits and the editor preview are never counted. Completion rate = visits that finished the video / visits that played it. A booking or button click is interest, not an appointment or a sale. A lead counts only after the server stored the form; lead conversion rate = leads / views. All numbers are counted from stored events.</p>
      {onExperimentsChange ? <ExperimentsPanel value={Array.isArray(config?.experiments) ? config.experiments : []} onChange={onExperimentsChange} /> : null}
      <InsightsPanel stats={stats} events={events} config={config} duration={videoSeconds} />
      <HeatPanel pageId={pageId} published={published} />
    </div>
  )
}
