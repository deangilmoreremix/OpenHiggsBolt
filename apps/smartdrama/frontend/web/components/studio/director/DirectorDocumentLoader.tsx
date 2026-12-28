'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Alert, Modal, Radio, Spin, message } from 'antd'
import type { DirectorSceneData } from '@/types/studio'
import { useStudioUiStore } from '@/stores/studioUi'
import { useUserStore } from '@/stores/user'
import { useCanvasProjectRuntime } from '@/components/studio/free/CanvasProjectRuntimeContext'
import { usePrevizAssistantIdentity } from '@/components/previz/usePrevizAssistantIdentity'
import { readThreePrevizLocal, threePrevizStorageKey, type ThreePrevizLocalRecord } from '@/utils/studio/threePrevizStorage'
import { resolveThreePrevizRecovery } from '@/utils/studio/threePrevizRecovery'

export interface DirectorLoadedDocument {
  key: string
  owner: string
  revision: number
  canvasBase?: string
  recovered?: DirectorSceneData
}

export function DirectorDocumentLoader({ nodeId, children }: {
  nodeId: string
  children: (document: DirectorLoadedDocument) => ReactNode
}) {
  const runtime = useCanvasProjectRuntime()
  const scope = useStudioUiStore(state => state.scopeKey)
  const hydrated = useStudioUiStore(state => state.hydrated)
  const node = useStudioUiStore(state => state.nodes.find(node => node.id === nodeId))
  const sceneId = node?.data.directorSceneId
  const source = useStudioUiStore(state => sceneId ? state.directorScenes[sceneId] : undefined)
  const userId = useUserStore(state => state.user?.id)
  const identity = usePrevizAssistantIdentity()
  const actor = userId ?? identity.actorId
  const owner = actor ? `user:${String(actor)}` : ''
  const key = owner && scope && sceneId ? threePrevizStorageKey(owner, scope, sceneId) : ''
  const sourceRef = useRef(source)
  sourceRef.current = source
  const [loaded, setLoaded] = useState<({ key: string; record?: ThreePrevizLocalRecord } & Awaited<ReturnType<typeof resolveThreePrevizRecovery>>)>()
  const [choice, setChoice] = useState<'local' | 'canvas'>('local')
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!key) return
    let current = true
    setError('')
    setChoice('local')
    void readThreePrevizLocal(key).then(async record => {
      const decision = await resolveThreePrevizRecovery(record, sourceRef.current)
      if (current) setLoaded({ key, record, ...decision })
    }).catch(error => { if (current) setError(error instanceof Error ? error.message : 'Failed to restore local 3D previz') })
    return () => { current = false }
  }, [key, retry])
  const close = () => useStudioUiStore.getState().closeDirector()
  const active = loaded?.key === key ? loaded : undefined
  const missing = hydrated && Boolean(node) && (!sceneId || Boolean(runtime?.project && active && !source && !active.recovered))
  useEffect(() => {
    if (!missing) return
    const current = useStudioUiStore.getState()
    if (current.scopeKey !== scope || current.directorOpenNodeId !== nodeId) return
    if (sceneId && current.directorScenes[sceneId]) return
    current.closeDirector()
    void message.warning({ key: 'director-missing-scene', content: 'This 3D previz node has no usable scene; delete and recreate it.' })
  }, [missing, nodeId, sceneId, scope])
  if (missing) return null
  if (error || identity.error && !owner) return <div className="director-stage">
    <Modal open centered title="Unable to read 3D previz" getContainer={false} onCancel={close} cancelText="Back to canvas" okText="Reload"
      onOk={() => { identity.retry(); setRetry(value => value + 1) }}>
      <Alert type="error" showIcon message={error || identity.error} />
    </Modal>
  </div>
  if (!key || !active) return <div className="director-stage director-document-state" role="status"><Spin /><p>Loading 3D previz project…</p></div>
  if (active.conflict && active.record) return <div className="director-stage">
    <Modal open centered title="Choose the scene to keep editing" width={480} getContainer={false} onCancel={close}
      cancelText="Back to canvas" okText="Keep editing" onOk={() => {
        const recovered = choice === 'canvas' ? active.canvasWithModeling : active.record?.scene
        if (recovered) setLoaded({ ...active, recovered, conflict: false })
      }}>
      <p className="director-recovery-intro">Local and canvas scenes differ. The local copy was saved on  {active.record.savedAt.replace('T', ' ').slice(0, 19)}。</p>
      <Radio.Group className="director-recovery-options" aria-label="Scene recovery source" value={choice} onChange={event => setChoice(event.target.value)}>
        <Radio value="local"><strong>Full local project</strong><small>Keep using the local scene, modeling and storyboard.</small></Radio>
        {active.canvasWithModeling ? <Radio value="canvas"><strong>Canvas scene</strong><small>{source?.modeling ? 'Use the full scene, modeling and storyboard saved on canvas.' : 'Use the canvas scene and keep compatible local modeling and storyboard.'}</small></Radio> : null}
      </Radio.Group>
    </Modal>
  </div>
  return children({ key, owner, revision: active.record?.revision ?? 0, canvasBase: active.canvasBase, recovered: active.recovered })
}
