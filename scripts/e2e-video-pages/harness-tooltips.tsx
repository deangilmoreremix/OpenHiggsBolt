'use client'
// TEMPORARY e2e harness (not committed to app/): the real PublishPanel (https origin) plus a row of the stat help buttons pushed to the
// right edge, so the tooltip clamping and the 390 px layout can be measured in a real browser.
import { useState } from 'react'
import PublishPanel from '@/src/apps/video-pages/PublishPanel'
import VpTip from '@/src/apps/video-pages/VpTip'
import type { VpTipId } from '@/src/apps/video-pages/tooltipCopy'

const STATS: [string, VpTipId][] = [['Views', 'statViews'], ['Unique visitors', 'statUnique'], ['Completion rate', 'statCompletion'], ['Lead conversion rate', 'statLeadRate'], ['Booking and purchase', 'statBookingPurchase'], ['Offer dates', 'offerWindow']]

export default function HarnessTooltips() {
  const [publish, setPublish] = useState<any>({})
  const page = { id: 'tipPage01', title: 'Tip page', published: true, config: { subhead: 'A subhead', publish } }
  return (
    <div style={{ minHeight: '100vh', background: '#050505', color: '#fff', padding: 16 }} data-root>
      <div data-stats style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
        {STATS.map(([l, id]) => <div key={id} style={{ fontSize: 11, textAlign: 'right' }}>{l} <VpTip id={id} /></div>)}
      </div>
      <PublishPanel page={page} publish={publish} onChange={setPublish} origin="https://smartvid.app" />
    </div>
  )
}
