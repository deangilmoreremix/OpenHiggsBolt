'use client'

import { useEffect, useRef, useState } from 'react'
import type { SeriesCapabilities } from '../../types/assistant-series'

/** System confirmation UI. It never chooses Agent questions, episode order, or creative workflow. */
export function AssistantSeriesPreview({ preview, pending, onConfirm, onRepreview }: {
  preview: SeriesCapabilities
  pending: boolean
  onConfirm: () => Promise<void>
  onRepreview: () => void
}) {
  const [acceptedDigest, setAcceptedDigest] = useState<string | null>(null), [error, setError] = useState<string | null>(null)
  const active = useRef(true), submitting = useRef(false)
  useEffect(() => { active.current = true; return () => { active.current = false } }, [])
  const accepted = acceptedDigest === preview.capabilityDigest
  const canCommit = preview.allowed && preview.items.length > 0 && preview.items.every(item => item.allowed)
  const confirm = async () => {
    if (!accepted || !canCommit || pending || submitting.current) return
    submitting.current = true; setError(null)
    try { await onConfirm() } catch (cause) { if (active.current) setError(cause instanceof Error ? cause.message : 'Batch adoption unconfirmed, verify the original action') }
    finally { submitting.current = false }
  }
  return <section aria-label="Batch script adoption preview" className="assistant-card flex flex-col gap-3">
    <strong>{preview.mode === 'APPEND_NEW' ? 'Append preview' : 'Update preview'} · total {preview.items.length}  eps</strong>
    <p className="text-sm">Check the full batch below. On confirm the server adopts it in one transaction; any changed target version rejects the whole batch, never partially.</p>
    <ol className="list-inside list-decimal space-y-3">{preview.items.map(item => <li key={item.itemIndex}>
      <span>Episode {item.episodeNo}{item.proposedTitle ? ' · ' + item.proposedTitle : ''}</span>
      {item.proposedDescription ? <p className="whitespace-pre-wrap text-xs">{item.proposedDescription}</p> : null}
      <p className="text-xs">{item.effectiveCharCount}  chars · source range {item.sourceCharStart}–{item.sourceCharEnd}</p>
      {item.currentTargetRevision ? <details><summary>Saved version to be updated</summary><code className="break-all text-xs">{item.currentTargetRevision}</code></details> : <p className="text-xs">New episodes will be added; existing ones are not overwritten</p>}
      {!item.allowed ? <p role="alert">Target cannot be adopted: {item.reason || 'Please preview again'}</p> : null}
    </li>)}</ol>
    {!preview.allowed ? <p role="alert">Batch cannot be adopted: {preview.reason || 'Please preview again'}</p> : null}
    <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={accepted} disabled={!canCommit || pending} onChange={event => setAcceptedDigest(event.target.checked ? preview.capabilityDigest : null)} />I have checked all {preview.items.length}  episodes and agree to adopt the batch</label>
    <div className="flex flex-wrap gap-2">
      <button type="button" className="min-h-11 rounded-lg border px-4" disabled={pending} onClick={onRepreview}>Preview again</button>
      <button type="button" className="min-h-11 rounded-lg border px-4" disabled={!canCommit || !accepted || pending} onClick={() => void confirm()}>Confirm batch adoption</button>
    </div>
    {error ? <p role="alert">{error}</p> : null}
  </section>
}
