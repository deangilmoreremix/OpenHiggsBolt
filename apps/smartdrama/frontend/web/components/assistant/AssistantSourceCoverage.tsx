'use client'

import { useEffect, useRef, useState } from 'react'
import { Button } from 'antd'
import type { AssistantApi } from '~/utils/business/assistant'
import type { AssistantSourceCoverage as Coverage, AssistantSourceRef } from '~/types/assistant-artifact'
import { assistantErrorMessage } from '~/utils/assistant/assistantRequestCoordinator'

export function AssistantSourceCoverage({ source, runId, api, onReadEvidence }: {
  source: Pick<AssistantSourceRef, 'sourceRevisionId'> & { purpose?: string };  runId: string; api: AssistantApi; onReadEvidence: (artifactId: string) => void
}) {
  const alive = useRef(true)
  const pending = useRef(false)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const [value, setValue] = useState<Coverage | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const read = async (more = false) => {
    if (pending.current) return
    pending.current = true; setBusy(true); setError(null)
    try {
      const page = await api.artifactCoverage(runId, source.sourceRevisionId, more ? value?.nextCursor || undefined : undefined)
      if (!alive.current) return
      if (page.sourceRevisionId !== source.sourceRevisionId || !Number.isSafeInteger(page.coveredChunks) || !Number.isSafeInteger(page.totalChunks)
        || page.coveredChunks < 0 || page.totalChunks < page.coveredChunks) throw new Error('Invalid source coverage response')
      if (more && page.nextCursor && page.nextCursor === value?.nextCursor) throw new Error('Coverage pagination did not advance')
      if (page.items.some((item) => item.sourceRevisionId !== source.sourceRevisionId)) throw new Error('Coverage record does not belong to this source version')
      setValue({ ...page, items: more && value ? [...new Map([...value.items, ...page.items].map((item) => [item.coverageId, item])).values()] : page.items })
    } catch (cause) { if (alive.current) setError(assistantErrorMessage(cause)) }
    finally { pending.current = false; if (alive.current) setBusy(false) }
  }
  return <section className="assistant-card assistant-card-compact flex flex-col gap-2 rounded-lg border border-[var(--studio-ui-border,rgba(255,255,255,0.15))]" aria-label="Source coverage">
    <span className="text-xs">Fixed source version{source.purpose ? ' · ' + source.purpose : ''}</span>
    <Button size="small" loading={busy} onClick={() => void read()}>{value ? 'Refresh source coverage' : 'View source coverage'}</Button>
    {value ? <>
      <p role="status" className="text-xs">Read or adopted {value.coveredChunks} / {value.totalChunks}  source segments; uncovered ones are not considered reviewed.</p>
      <progress value={value.coveredChunks} max={Math.max(1, value.totalChunks)} aria-label="Source coverage ratio" />
      {value.items.map((item) => <article key={item.coverageId} className="text-xs leading-5"><p>Segment {item.chunkIndex + 1} · {item.purpose}{item.notes ? ' · ' + item.notes : ''}</p>{item.evidenceArtifactId ? <Button size="small" onClick={() => onReadEvidence(item.evidenceArtifactId!)}>Reading coverage evidence</Button> : null}</article>)}
      {value.nextCursor ? <Button size="small" disabled={busy} onClick={() => void read(true)}>More coverage records</Button> : null}
    </> : null}
    {error ? <p role="alert" className="text-xs">{error}</p> : null}
  </section>
}
