'use client'

import { CameraOutlined, LoadingOutlined } from '@ant-design/icons'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PrevizNode, PrevizScene } from '@/types/previz'
import { followCameraSubjects, type FollowCameraSubject } from '@/utils/previz/followCamera'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'
import { Choice } from './PrevizControls'
import './previz-follow-camera.css'

export function PrevizFollowCamera({ scene, node, selectedObjectId, readOnly, onCreate }: {
  scene: PrevizScene; node: PrevizNode; selectedObjectId?: string; readOnly?: boolean
  onCreate: (subject: FollowCameraSubject, signal: AbortSignal, progress: (value: number) => void) => Promise<void>
}) {
  const catalog = useMemo(() => {
    try { return { ...followCameraSubjects(scene, node, selectedObjectId), error: '' } }
    catch (cause) { return { items: [], suggested: '', error: cause instanceof Error ? cause.message : 'Unable to read model objects' } }
  }, [scene, node, selectedObjectId])
  const [chosen, setChosen] = useState<string | null>(null)
  const subject = chosen ?? catalog.suggested
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState('')
  const operation = useRef<AbortController | null>(null)
  const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; operation.current?.abort() } }, [])
  const reason = readOnly ? 'Project is read-only; cannot add a camera' : catalog.error || (!catalog.items.some(item => item.key === subject) ? 'Select an object to follow first' : scene.timeline.frameCount > 1800 ? 'Shorten the previz to 60 seconds or less first' : '')
  const create = async () => {
    if (operation.current || reason) return
    const controller = new AbortController()
    operation.current = controller; setError(''); setProgress(0)
    try {
      await onCreate({ nodeId: node.id, objectId: catalog.items.find(item => item.key === subject)?.objectId }, controller.signal,
        value => { if (mounted.current && !controller.signal.aborted) setProgress(value) })
    } catch (cause) {
      if (mounted.current && !controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Unable to add follow camera')
    } finally {
      if (operation.current === controller) { operation.current = null; if (mounted.current) setProgress(null) }
    }
  }
  return <section className="pv-follow-camera" aria-label="Add follow camera">
    <Choice showLabel label="Follow object" value={subject || '@choose'} disabled={progress !== null}
      items={[...(!subject ? [{ key: '@choose', label: 'Choose a moving object' }] : []), ...catalog.items]}
      onChange={value => { if (value !== '@choose') { setChosen(value); setError('') } }} />
    <div className="pv-follow-camera__actions">
      <StudioCanvasTooltip title={reason || 'Reads the current animation and builds position and aim tracks from the current view angle'}>
        <button type="button" className="pv-secondary pv-wide" aria-label="Add follow camera" aria-busy={progress !== null} disabled={Boolean(reason) || progress !== null} onClick={() => void create()}>
          {progress !== null ? <LoadingOutlined spin aria-hidden /> : <CameraOutlined aria-hidden />}
          {progress !== null ? `Building follow track ${Math.round(progress * 100)}%` : 'Add follow camera'}
        </button>
      </StudioCanvasTooltip>
      {progress !== null ? <button type="button" className="pv-secondary" onClick={() => operation.current?.abort()}>Cancel</button> : null}
    </div>
    <p className="pv-help">Creates an editable camera along the animation; no path drawing needed. Re-add after changing the source animation.</p>
    {error || catalog.error ? <p className="pv-follow-camera__error" role="alert">{error || catalog.error}</p> : null}
  </section>
}
