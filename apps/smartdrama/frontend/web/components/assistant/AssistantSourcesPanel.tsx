'use client'

import { useEffect, useRef, useState } from 'react'
import { Button, Modal } from 'antd'
import type { AssistantArtifactChunk, AssistantArtifactSummary, AssistantSourceManifest, AssistantSourceRevision } from '~/types/assistant-artifact'
import type { AssistantApi } from '~/utils/business/assistant'
import type { AssistantSessionStore } from '~/utils/assistant/assistantSessionStore'
import { mergeAssistantSourceContent } from '~/utils/assistant/assistantArtifacts'
import { assistantErrorMessage } from '~/utils/assistant/assistantRequestCoordinator'
import { AssistantArtifactReader } from './AssistantArtifactReader'
import { AssistantSourceCoverage } from './AssistantSourceCoverage'

function sourceTitle(source: AssistantSourceRevision): string {
  return ({ SCRIPT: 'Script source', DOCUMENT: 'Reference document source', FREE_CANVAS: 'Canvas source', FLOW_ENTITY: 'Creative asset source' } as Record<string, string>)[source.sourceKind] || 'Referenced source'
}

/** 列表发现与分片读取均按真实 run 的冻结 manifest 授权，不搜索全账号。 */
export function AssistantSourcesPanel({ store, runIds, eventSeq }: { store: AssistantSessionStore; runIds: string[]; eventSeq: number }) {
  const [selected, setSelected] = useState('')
  const runId = runIds.includes(selected) ? selected : runIds[0] || ''
  const [result, setResult] = useState<{ runId: string; items: AssistantSourceRevision[]; cursor: string | null } | null>(null)
  const [manifest, setManifest] = useState<AssistantSourceManifest | null>(null)
  const [manifestError, setManifestError] = useState<string | null>(null)
  const [opened, setOpened] = useState<{ runId: string; source: AssistantSourceRevision } | null>(null)
  const [evidence, setEvidence] = useState<AssistantArtifactSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)
  const generation = useRef(0)
  const morePending = useRef(false)
  useEffect(() => {
    const current = ++generation.current
    morePending.current = false
    if (!runId) return
    void Promise.allSettled([store.api.sourceManifest(runId), store.api.sourcePage(runId)]).then(([references, sources]) => {
      if (generation.current !== current) return
      if (references.status === 'fulfilled') { setManifest(references.value); setManifestError(null) }
      else { setManifest(null); setManifestError(assistantErrorMessage(references.reason)) }
      if (sources.status === 'fulfilled') { setResult({ runId, items: sources.value.items, cursor: sources.value.nextCursor }); setError(null) }
      else setError(assistantErrorMessage(sources.reason))
      setBusy(false)
    })
    return () => { generation.current += 1 }
  }, [store, runId, eventSeq, reload])
  const more = async () => {
    if (!result?.cursor || result.runId !== runId || morePending.current) return
    const current = generation.current
    morePending.current = true; setBusy(true)
    try {
      const page = await store.api.sourcePage(runId, result.cursor)
      if (generation.current !== current) return
      if (page.nextCursor === result.cursor) throw new Error('Source list pagination did not advance')
      setResult({ runId, items: [...new Map([...result.items, ...page.items].map((item) => [item.sourceRevisionId, item])).values()], cursor: page.nextCursor }); setError(null)
    } catch (cause) { if (generation.current === current) setError(assistantErrorMessage(cause)) }
    finally { if (generation.current === current) { morePending.current = false; setBusy(false) } }
  }
  const readEvidence = async (artifactId: string) => {
    const current = generation.current
    try {
      const artifact = await store.api.artifactDetail(artifactId)
      if (generation.current === current) setEvidence(artifact)
    } catch (cause) { if (generation.current === current) setError(assistantErrorMessage(cause)) }
  }
  if (!runId) return null
  const items = result?.runId === runId ? result.items : []
  const references = manifest?.runId === runId ? manifest : null
  if (!items.length && !references?.items.length && !error && !manifestError && runIds.length < 2) return null
  return <section aria-label="Referenced source" className="flex min-w-0 flex-col gap-3">
    <div className="flex flex-wrap items-center gap-2"><strong className="text-sm">Referenced source</strong><Button size="small" onClick={() => setReload((value) => value + 1)}>Refresh sources</Button></div>
    {runIds.length > 1 ? <details><summary className="cursor-pointer text-xs">Choose the source's round</summary><div className="flex flex-wrap gap-2">{runIds.map((id, index) => <Button key={id} size="small" type={id === runId ? 'primary' : 'default'} onClick={() => { setSelected(id); setOpened(null); setEvidence(null) }}>{index === 0 ? 'Latest round' : 'Past round ' + index}</Button>)}</div></details> : null}
    {manifestError ? <p role="alert" className="text-xs">Source reference not restored yet: {manifestError}</p> : null}
    {references?.items.length ? <section aria-label="Fixed source version" className="flex flex-col gap-2">
      <p className="text-xs">This round uses the fixed versions below. Later editor changes do not replace them.</p>
      {references.items.map((item, index) => <div key={(item.documentId || item.scriptId) + ':' + item.version + ':' + index} className="rounded-lg border border-[var(--studio-ui-border,rgba(255,255,255,0.2))] p-3">
        <strong className="text-sm">{item.kind === 'DOCUMENT' ? 'Reference document source' : 'Script source'} · version  {item.version}{item.selection ? ' · includes selections' : ''}</strong>
        <p role="status" className="text-xs">{item.snapshotStatus === 'ACTIVE' ? 'Source snapshot saved; read the text and coverage below.' : 'Reference fixed, waiting for the assistant to import it. The snapshot is not readable yet.'}</p>
      </div>)}
      {references.allowedActions.includes('REFRESH_CONTEXT') && store.getSnapshot().snapshot?.activeRun?.runId === runId ? <p className="text-xs">To use current edits instead, use "Update referenced content" above, save the draft and recheck the budget.</p> : null}
    </section> : null}
    {error ? <p role="alert" className="text-xs">{error}</p> : null}
    {items.map((source) => <article key={source.sourceRevisionId} className="assistant-card assistant-card-compact flex flex-col gap-2 rounded-xl border border-[var(--studio-ui-border,rgba(255,255,255,0.2))]">
      <strong className="text-sm">{sourceTitle(source)}</strong><p className="text-xs">Fixed version · {Number.isSafeInteger(source.charCount) ? source.charCount.toLocaleString() + ' characters' : 'length unverified'} · {source.chunkCount}  segments</p>
      <Button size="small" onClick={() => setOpened({ runId, source })}>Read source and coverage</Button>
    </article>)}
    {!items.length && !references?.items.length && !error && !manifestError ? <p className="text-xs">No authorized sources imported in this round.</p> : null}
    {result?.runId === runId && result.cursor ? <Button loading={busy} onClick={() => void more()}>More sources</Button> : null}
    {opened ? <Modal open title={sourceTitle(opened.source)} width={960} footer={null} onCancel={() => setOpened(null)} destroyOnHidden className="assistant-artifact-dialog" styles={{ body: { maxHeight: '78dvh', overflow: 'auto' } }}>
      <SourceDocument key={opened.runId + ':' + opened.source.sourceRevisionId} runId={opened.runId} source={opened.source} api={store.api} onReadEvidence={(id) => void readEvidence(id)} />
    </Modal> : null}
    {evidence ? <AssistantArtifactReader key={evidence.artifactId} artifact={evidence} api={store.api} store={store} onClose={() => setEvidence(null)} /> : null}
  </section>
}

function SourceDocument({ runId, source, api, onReadEvidence }: { runId: string; source: AssistantSourceRevision; api: AssistantApi; onReadEvidence: (id: string) => void }) {
  const [content, setContent] = useState<{ chunks: AssistantArtifactChunk[]; nextAfterChunkIndex: number; complete: boolean }>({ chunks: [], nextAfterChunkIndex: -1, complete: false })
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const alive = useRef(true)
  const pending = useRef(false)
  useEffect(() => {
    alive.current = true
    let active = true
    void api.sourceContent(runId, source.sourceRevisionId).then((page) => mergeAssistantSourceContent(source, [], page))
      .then((value) => { if (active) setContent(value) })
      .catch((cause) => { if (active) setError(assistantErrorMessage(cause)) })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false; alive.current = false }
  }, [api, runId, source])
  const more = async () => {
    if (busy || pending.current || content.complete) return
    pending.current = true; setBusy(true); setError(null)
    try {
      const page = await api.sourceContent(runId, source.sourceRevisionId, content.nextAfterChunkIndex)
      const value = await mergeAssistantSourceContent(source, content.chunks, page)
      if (!alive.current) return
      if (!value.complete && value.nextAfterChunkIndex <= content.nextAfterChunkIndex) throw new Error('No new full source chunks yet, try again later')
      setContent(value)
    } catch (cause) { if (alive.current) setError(assistantErrorMessage(cause)) }
    finally { pending.current = false; if (alive.current) setBusy(false) }
  }
  return <div className="assistant-panel assistant-artifact-reader flex min-w-0 flex-col gap-3">
    <p role="status" className="text-sm">{content.complete ? 'Full source read and verified' : 'Read ' + content.chunks.length + ' / ' + source.chunkCount + ' source segments'}</p>
    <p className="text-xs">Reading here does not count toward the agent's reading or adoption progress.</p>
    {error ? <p role="alert" className="text-xs">{error}</p> : null}
    <section aria-label="Source text" tabIndex={0} className="assistant-artifact-body rounded-xl border border-[var(--studio-ui-border,rgba(255,255,255,0.2))]">
      {content.chunks.map((chunk) => <pre key={chunk.chunkIndex} className="whitespace-pre-wrap break-words font-sans text-sm leading-6">{chunk.content}</pre>)}
    </section>
    {!content.complete ? <Button loading={busy} onClick={() => void more()}>{error ? 'Retry reading source' : 'Continue reading source'}</Button> : null}
    <AssistantSourceCoverage source={source} runId={runId} api={api} onReadEvidence={onReadEvidence} />
  </div>
}
