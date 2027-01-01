'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Modal } from 'antd'
import type { AssistantAdoptionAdapter, AssistantAdoptionTarget, AssistantArtifactDetail } from '~/types/assistant-artifact'
import type { AssistantSessionStore } from '~/utils/assistant/assistantSessionStore'
import { assistantCommandId, assistantDigest, assistantErrorMessage } from '~/utils/assistant/assistantRequestCoordinator'

const actionLabel = (target: AssistantAdoptionTarget) => /^(采用|Adopt)/.test(target.displayName) ? target.displayName : 'Adopt into ' + target.displayName

export function AssistantArtifactAdoption({ artifact, store, adapter, complete }: {
  artifact: AssistantArtifactDetail; store: AssistantSessionStore; adapter: AssistantAdoptionAdapter; complete: boolean
}) {
  const [targets, setTargets] = useState<AssistantAdoptionTarget[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)
  const alive = useRef(true)
  const locked = useRef(false)
  const releaseLease = useRef<(() => Promise<void>) | undefined>(undefined)
  const release = useCallback(async () => { const fn = releaseLease.current; releaseLease.current = undefined; await fn?.().catch(() => undefined) }, [])
  const sessionId = store.getSnapshot().snapshot?.sessionId
  const contextKey = assistantDigest(adapter.capabilityContext?.() || {})
  useEffect(() => {
    alive.current = true
    if (!sessionId) return
    let active = true
    void store.api.adoptionCapabilities(sessionId, artifact.artifactId, JSON.parse(contextKey)).then((value) => {
      if (!active) return
      if (value.artifactId !== artifact.artifactId) throw new Error('Artifact mismatch on adoption, please reload')
      setTargets(value.targets); setError(null)
    }).catch((cause) => { if (active) setError(assistantErrorMessage(cause)) })
    return () => { active = false; alive.current = false; void release() }
  }, [store, sessionId, artifact.artifactId, reload, adapter, release, contextKey])
  const begin = async (target: AssistantAdoptionTarget) => {
    if (!sessionId || locked.current || !complete || !store.getSnapshot().writable || store.getSnapshot().busy || store.getSnapshot().pendingCommand) return
    locked.current = true; setBusy(true); setError(null)
    try {
      const prepared = await adapter.prepare(target)
      if (!alive.current) { await prepared.release?.(); return }
      releaseLease.current = prepared.release
      const fresh = await store.api.adoptionCapabilities(sessionId, artifact.artifactId, adapter.capabilityContext?.())
      if (!alive.current || store.getSnapshot().snapshot?.sessionId !== sessionId) { await release(); return }
      prepared.assertUnchanged()
      const current = fresh.targets.find((item) => item.targetKind === target.targetKind && item.targetObjectId === target.targetObjectId)
      if (fresh.artifactId !== artifact.artifactId || !current?.allowed || !current.currentTargetRevision || !adapter.supports(current)) throw new Error('The target can no longer be adopted into; reload the adoption scope')
      if (prepared.targetRevision && current.currentTargetRevision !== prepared.targetRevision) throw new Error('The server target changed; check the latest version first')
      setTargets(fresh.targets)
      Modal.confirm({ title: actionLabel(current) + '?', content: 'This saves this full version as a new version of the target. Editing state is rechecked on confirm; review existing content first.',
        okText: 'Confirm adoption', cancelText: 'Cancel', onCancel: release, onOk: async () => {
          try {
          if (!alive.current || store.getSnapshot().snapshot?.sessionId !== sessionId) throw new Error('Session switched, please redo')
          prepared.assertUnchanged()
          const accepted = await store.execute('adopt', { ...prepared.context, sessionId, artifactId: artifact.artifactId,
            contentHash: artifact.contentHash, targetKind: current.targetKind, targetObjectId: current.targetObjectId,
            expectedTargetRevision: current.currentTargetRevision, clientRequestId: assistantCommandId() })
          if (!accepted && alive.current) setError(store.getSnapshot().error || 'Adoption unconfirmed, verify the original action')
          if (alive.current) setReload((value) => value + 1)
          } catch (cause) { if (alive.current) setError(assistantErrorMessage(cause)) }
          finally { await release() }
        } })
    } catch (cause) { await release(); if (alive.current) setError(assistantErrorMessage(cause)) }
    finally { locked.current = false; if (alive.current) setBusy(false) }
  }
  const pending = store.getSnapshot().pendingCommand
  const available = targets.filter((target) => adapter.supports(target))
  if (!available.length && !error && pending?.action !== 'adopt') return null
  return <section className="flex flex-col gap-2" aria-label="Adopt artifact">
    <h3 className="text-sm font-medium">Adopt into editor</h3>
    {available.map((target) => <Button key={target.targetKind + ':' + target.targetObjectId} disabled={!target.allowed || !complete || busy || !store.getSnapshot().writable || store.getSnapshot().busy || !!pending} loading={busy} onClick={() => void begin(target)}>{actionLabel(target)}</Button>)}
    {available.some((target) => !target.allowed) ? <p className="text-xs">{available.some((target) => target.reasonCode === 'SCRIPT_CONTENT_TOO_LARGE') ? 'This version exceeds the single-script limit; generate or choose a single-episode script version.' : 'The target cannot be adopted into now; check the artifact and target status.'}</p> : null}
    {!complete && available.length ? <p className="text-xs">You can adopt this version after its text is fully read and verified.</p> : null}
    {pending?.action === 'adopt' ? <><p className="text-xs">Adoption result pending; verification reuses the original action ID.</p><Button disabled={!store.getSnapshot().writable || store.getSnapshot().busy} onClick={() => void store.retryPending()}>Verify adoption result</Button></> : null}
    {error ? <p role="alert" className="text-xs">{error}</p> : null}
  </section>
}
