'use client'
/**
 * What everyone sees in Video Outreach until they buy it: a read-only sample campaign, laid out like the real
 * editor and filled in with the real merge logic, so they can see exactly what they would get. Every control
 * opens the upgrade prompt; nothing here reads or writes the user's data and no /api/outreach call is made.
 * (The API routes refuse anyone without the purchase, so this screen is not the security boundary.)
 */
import { Copy, Download, Lock, Mail, Plus, Upload } from 'lucide-react'
import { ui } from '../video-pages/ui'
import { DEFAULT_BODY, DEFAULT_SUBJECT, MERGE_TAGS, renderMessage, type RecipientStatus } from '@/src/lib/outreach/merge'

const SAMPLE_VIDEO = 'https://example.com/your-video.mp4'

const SAMPLE_CAMPAIGN = { name: 'Spring promo (sample)', subject: DEFAULT_SUBJECT, body: DEFAULT_BODY, video_url: SAMPLE_VIDEO }

const SAMPLE_RECIPIENTS: { id: string; fields: Record<string, string>; video_url: string | null; status: RecipientStatus }[] = [
  { id: 's1', fields: { email: 'ann@acme.example', firstname: 'Ann', company: 'Acme Plumbing' }, video_url: null, status: 'ready' },
  { id: 's2', fields: { email: 'ben@northwind.example', firstname: 'Ben', company: 'Northwind Dental' }, video_url: null, status: 'draft' },
  { id: 's3', fields: { email: 'carla@brightside.example', firstname: 'Carla', company: 'Brightside Realty' }, video_url: null, status: 'sent' },
]

export default function VideoOutreachPreview({ onUnlock }: { onUnlock: () => void }) {
  const first = SAMPLE_RECIPIENTS[0]
  const sample = renderMessage(SAMPLE_CAMPAIGN, first)

  return (
    <div className={ui.root} data-testid="video-outreach-preview">
      <div className={ui.body}>
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-black text-white">Video Outreach</h1>
            <p className="text-sm text-white/50">Send a video to a list of people, each with a message that uses their name and company.</p>
          </div>
          <button className={ui.primary} onClick={onUnlock}><Plus size={14} />New campaign</button>
        </div>

        <div className="mb-6 flex flex-wrap items-center gap-4 rounded-xl border border-amber-400/30 bg-amber-400/10 p-4" role="note">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5" aria-hidden="true"><Lock size={18} className="text-amber-300" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-white">Video Outreach is sold separately</p>
            <p className="text-xs text-white/60">You&apos;re looking at a read-only sample. Buy Video Outreach to create your own campaigns, import your list and send.</p>
          </div>
          <button className={ui.primary} onClick={onUnlock} data-testid="outreach-unlock">Unlock Video Outreach</button>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section className="space-y-4" aria-label="Sample campaign">
            <label className="block"><span className={ui.label}>Campaign name</span>
              <input className={ui.input} value={SAMPLE_CAMPAIGN.name} readOnly onClick={onUnlock} /></label>
            <div className={ui.panel}>
              <span className={ui.label}>Video</span>
              <button type="button" onClick={onUnlock} className="mt-2 flex h-40 w-full items-center justify-center rounded-lg border border-dashed border-white/15 bg-black/40 text-sm text-white/40 hover:text-white/70">
                Your video goes here: pick one from your library, upload it or paste a link
              </button>
            </div>
            <label className="block"><span className={ui.label}>Subject</span>
              <input className={ui.input} value={SAMPLE_CAMPAIGN.subject} readOnly onClick={onUnlock} /></label>
            <label className="block"><span className={ui.label}>Message</span>
              <textarea className={`${ui.input} min-h-[160px]`} value={SAMPLE_CAMPAIGN.body} readOnly onClick={onUnlock} /></label>
            <p className="text-xs text-white/40">Merge tags: {MERGE_TAGS.map((t) => `{{${t}}}`).join('  ')}.</p>
          </section>

          <section className="space-y-4" aria-label="Sample recipients">
            <div className="flex flex-wrap items-center gap-2">
              <button className={ui.primary} onClick={onUnlock}><Upload size={14} />Import CSV</button>
              <button className={ui.ghost} onClick={onUnlock}><Download size={14} />Export mail-merge CSV</button>
              <span className="text-xs text-white/40">3 sample recipients</span>
            </div>

            <div className={ui.panel} data-testid="outreach-sample-preview">
              <span className={ui.label}>Preview for {first.fields.firstname}</span>
              <p className="text-sm font-semibold text-white mt-2">{sample.subject}</p>
              <pre className="text-sm text-white/70 whitespace-pre-wrap font-sans mt-1">{sample.body}</pre>
            </div>

            <ul className="space-y-2">
              {SAMPLE_RECIPIENTS.map((r) => (
                <li key={r.id} className={`${ui.card} flex flex-wrap items-center gap-2`}>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{r.fields.firstname}</div>
                    <div className="text-xs text-white/40 truncate">{r.fields.email} · {r.fields.company}</div>
                  </div>
                  <span className={ui.chipMuted}>{r.status}</span>
                  <button className={ui.ghost} onClick={onUnlock}><Mail size={14} />Email</button>
                  <button className={ui.ghost} onClick={onUnlock} aria-label="Copy message"><Copy size={14} /></button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  )
}
