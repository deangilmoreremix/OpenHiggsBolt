'use client'
/**
 * The visible side of one website read (VP-001/VP-002): the Quick / Deep / Complete choice and the live status panel.
 * Every number shown comes from the server's own status answers (pages read, pictures found); nothing here is a timer or an estimate.
 */
import { availableModes, PHASE_LABEL } from '@/src/lib/landingPages/enhance/discoveryModes.js'
import type { DiscoveryScope } from './useBusinessDiscovery'
import type { RecoveryRecord } from './discoveryRecovery'
import { ui } from './ui'

export function DiscoveryModePicker({ value, onChange, disabled }: { value: DiscoveryScope; onChange: (m: DiscoveryScope) => void; disabled?: boolean }) {
  const modes = availableModes() as { id: DiscoveryScope; label: string; blurb: string; maxPages: number; maxAssets: number; reduced: boolean }[]
  return (
    <fieldset data-discovery-modes disabled={disabled} className="grid gap-2 min-w-0">
      <legend className={ui.label}>How thoroughly should we read it?</legend>
      <div role="radiogroup" aria-label="Read depth" className="grid gap-2 sm:grid-cols-3">
        {modes.map((m) => (
          <label key={m.id} data-mode={m.id} className={`${ui.card} cursor-pointer grid gap-1 min-w-0 ${value === m.id ? 'border-primary/60' : ''}`}>
            <span className="flex items-center gap-2 text-xs font-bold text-white">
              <input type="radio" name="discovery-mode" value={m.id} checked={value === m.id} onChange={() => onChange(m.id)} />
              {m.label}
            </span>
            <span className="text-[11px] text-white/50">Up to {m.maxPages} pages, {m.maxAssets} pictures{m.reduced ? ' (the most the server allows)' : ''}.</span>
            <span className="text-[11px] text-white/40">{m.blurb}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export type StatusSource = {
  phase: string; busy: boolean; error: string; notice: string
  restarting?: boolean
  progress: { pagesDone: number | null; pagesBudget: number; assets: number | null; sharedCrawl: boolean }
  result: { kind: 'complete' | 'partial'; scope: string; requested: string; fromCache: boolean; note: string } | null
  requested: string
}

const SCOPE_LABEL: Record<string, string> = { quick: 'Quick', deep: 'Deep', complete_profile: 'Complete' }

export default function DiscoveryStatus({ d, assetsShown, onCancel, onRetry, onUsePartial }: {
  d: StatusSource
  /** Pictures currently on screen (a partial answer may carry more than the last counter). */
  assetsShown?: number
  onCancel: () => void
  onRetry: () => void
  /** Offered after a stop or a failure when partial results exist: keep going with what was found. */
  onUsePartial?: () => void
}) {
  if (d.phase === 'idle') return null
  const active = d.busy
  const pages = d.progress.pagesDone
  const assets = d.progress.assets ?? assetsShown ?? null
  const partial = d.result?.kind === 'partial'
  return (
    <div data-discovery-status data-discovery-phase={d.phase} data-pages-done={pages ?? ''} data-assets-found={assets ?? ''} data-result-kind={d.result?.kind || ''} className={`${ui.panel} grid gap-2 text-xs min-w-0`}>
      <div role="status" aria-live="polite" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-white/80">
        <span data-phase-label className="font-bold text-white">{(PHASE_LABEL as Record<string, string>)[d.phase] || d.phase}{active && d.phase !== 'canceling' ? '…' : ''}</span>
        <span>{SCOPE_LABEL[d.requested] || d.requested} read</span>
        {active ? (
          <>
            <span data-counter-pages>Pages read: {pages === null ? `not reported yet (up to ${d.progress.pagesBudget})` : `${pages}${d.progress.pagesBudget ? ` of up to ${d.progress.pagesBudget}` : ''}`}</span>
            <span data-counter-assets>Pictures found: {assets ?? 'none yet'}</span>
          </>
        ) : null}
        {active && d.phase !== 'canceling' ? <button type="button" className={ui.ghost} onClick={onCancel}>Cancel</button> : null}
      </div>
      {active && pages !== null && d.progress.pagesBudget ? <progress aria-label="Pages read" className="w-full h-1" max={d.progress.pagesBudget} value={Math.min(pages, d.progress.pagesBudget)} /> : null}
      {active && d.restarting ? <p data-restarting role="status" className="text-[11px] text-white/50">Restarting the website read. This can take a little longer.</p> : null}
      {d.progress.sharedCrawl && active ? <p className="text-[11px] text-white/50">This site is already being read for another request, so this read shares it.</p> : null}
      {!active && (d.phase === 'completed' || d.phase === 'canceled' || d.phase === 'failed') && (pages !== null || assets !== null) ? <p data-final-counters className="text-white/60">Pages read: {pages ?? 'unknown'}. Pictures found: {assets ?? 'unknown'}.</p> : null}
      {partial ? <p data-partial-label role="note" className="text-amber-300">Partial result ({SCOPE_LABEL[d.result!.scope] || d.result!.scope}). {d.result!.note}</p> : null}
      {d.result?.kind === 'complete' && d.result.fromCache ? <p data-cache-note className="text-white/60">{d.notice || d.result.note}{onRetry ? <> <button type="button" data-reread className="underline text-white" onClick={onRetry}>Read again</button></> : null}</p> : null}
      {d.phase === 'canceled' || (d.notice && partial) ? <p data-cancel-note className="text-white/60">{d.notice}</p> : null}
      {d.phase === 'failed' && d.error ? <p role="alert" className="text-red-300">{d.error}</p> : null}
      {!active && (d.phase === 'failed' || d.phase === 'canceled') ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" data-retry className={ui.primary} onClick={onRetry}>{d.phase === 'canceled' ? 'Read again' : 'Try again'}</button>
          {partial && onUsePartial ? <button type="button" data-use-partial className={ui.ghost} onClick={onUsePartial}>Keep what was found</button> : null}
        </div>
      ) : null}
    </div>
  )
}


/** Shown after a reload when this user left a read running or edits unsaved (discoveryRecovery.ts): resume it, or throw it away. */
export function RecoveredReadBanner({ recovered, onResume, onDiscard }: { recovered: RecoveryRecord | null; onResume: () => void; onDiscard: () => void }) {
  if (!recovered) return null
  return (
    <div data-recovered-read role="status" className={`${ui.panel} flex flex-wrap items-center gap-3 text-xs text-white/80`}>
      <span>{recovered.jobId ? 'A website read was still running when this page closed' : 'You have unsaved edits to a business profile'}: {recovered.website.replace(/^https:\/\//, '')}.</span>
      <button type="button" data-resume-read className={ui.primary} onClick={onResume}>{recovered.jobId ? 'Resume' : 'Restore edits'}</button>
      <button type="button" data-discard-read className={ui.ghost} onClick={onDiscard}>Discard</button>
    </div>
  )
}
