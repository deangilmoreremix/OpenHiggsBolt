'use client'

import { useState } from 'react'
import { Button, InputNumber, Modal } from 'antd'
import { CopyOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import type { DirectorActorAction, DirectorActorActionClip, DirectorSceneData } from '@/types/studio'
import { StudioCanvasDropdownPopover } from '@/components/studio/canvas/StudioCanvasDropdownMenu'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'
import { StudioPanelSelectTrigger } from '@/components/studio/composer/StudioPanelSelectTrigger'
import { appendDirectorActorAction, DIRECTOR_ACTOR_ACTIONS, directorActionLabel, removeDirectorActorAction, updateDirectorActorAction } from '@/utils/studio/directorActorActions'
import { useDirectorPlaybackStore } from './directorPlaybackStore'
import './director-actor-actions.css'

export function DirectorActorActionsPanel({ scene, actorId, onChange, initialClipId, onOpenTimeline }: {
  scene: DirectorSceneData; actorId: string; onChange: (scene: DirectorSceneData) => void
  initialClipId?: string; onOpenTimeline?: () => void
}) {
  const [selectedId, setSelectedId] = useState(initialClipId)
  const [addOpen, setAddOpen] = useState(false)
  const [error, setError] = useState('')
  const actor = scene.objects.find(object => object.id === actorId && object.kind === 'actor')
  const clips = (scene.timeline?.actionClips ?? []).filter(clip => clip.actorId === actorId).sort((a, b) => a.start - b.start)
  const selected = clips.find(clip => clip.id === selectedId) ?? clips[0]
  if (!actor) return null
  const commit = (work: () => DirectorSceneData) => {
    try { onChange(work()); setError('') } catch (reason) { setError(reason instanceof Error ? reason.message : 'Failed to change action') }
  }
  const append = (action: DirectorActorAction, source?: DirectorActorActionClip) => commit(() => {
    const result = appendDirectorActorAction(scene, actorId, action, useDirectorPlaybackStore.getState().playhead, source)
    setSelectedId(result.clip.id)
    useDirectorPlaybackStore.getState().setPlaying(false)
    useDirectorPlaybackStore.getState().setPlayhead(result.clip.start)
    onOpenTimeline?.()
    return result.scene
  })
  return <div className="director-actor-actions">
    <p className="director-actor-actions__hint">The path decides where to go; actions decide how the body performs. The last pose holds at clip end, and the next action transitions from it.</p>
    {scene.timeline?.poseTracks?.some(track => track.objectId === actorId && track.keyframes.length) ?
      <p className="director-actor-actions__hint" role="status">This character has pose keyframes whose joints override actions. To play actions fully, adjust or remove that pose track.</p> : null}
    <div className="director-actor-actions__toolbar">
      <StudioCanvasDropdownPopover open={addOpen && !actor.locked} onOpenChange={setAddOpen} placement="bottomLeft" autoAdjustOverflow
        ariaLabel="Append character action" items={DIRECTOR_ACTOR_ACTIONS}
        onSelect={key => append(key as DirectorActorAction)}
        trigger={<StudioCanvasTooltip title={actor.locked ? 'Unlock the character to edit actions' : 'Appends a 3 s clip at the cursor or after existing actions'}>
          <Button size="small" icon={<PlusOutlined />} aria-label="Append action" disabled={actor.locked}>Append action</Button>
        </StudioCanvasTooltip>} />
      {onOpenTimeline ? <Button size="small" onClick={onOpenTimeline}>Expand timeline</Button> : null}
    </div>
    {!clips.length ? <div className="director-actor-actions__empty">Add running first, then crouching and crying; adjust each segment's timing below.</div> : null}
    <div className="director-actor-actions__list" role="group" aria-label="Action sequence">
      {clips.map((clip, index) => <button key={clip.id} type="button" aria-pressed={clip.id === selected?.id}
        className={clip.id === selected?.id ? 'is-active' : ''} onClick={() => {
          setSelectedId(clip.id); setError('')
          useDirectorPlaybackStore.getState().setPlaying(false)
          useDirectorPlaybackStore.getState().setPlayhead(clip.start)
        }}><span>{index + 1}</span><strong>{clip.assetName ?? directorActionLabel(clip.action)}</strong><small>{clip.start.toFixed(2)}–{clip.end.toFixed(2)} s</small></button>)}
    </div>
    {selected ? <ActionClipForm key={JSON.stringify([selected.id, selected.action, selected.start, selected.end, selected.speed, selected.intensity, selected.blendIn, selected.pose, selected.motion?.id])} clip={selected} locked={Boolean(actor.locked)}
      onSave={patch => commit(() => updateDirectorActorAction(scene, selected.id, {
        ...patch, ...(patch.action === 'pose' && !patch.pose ? { pose: { ...actor.pose } } : {})
      }))}
      onSnapshot={() => commit(() => updateDirectorActorAction(scene, selected.id, { action: 'pose', pose: { ...actor.pose } }))}
      onDuplicate={() => append(selected.action, selected)}
      onDelete={() => commit(() => removeDirectorActorAction(scene, selected.id))} /> : null}
    {error ? <p className="director-actor-actions__error" role="alert">{error}</p> : null}
    <p className="director-actor-actions__hint">Actions play in place. Add a path to move; the pose track overrides recorded joints for fine tuning.</p>
  </div>
}

function ActionClipForm({ clip, locked, onSave, onSnapshot, onDuplicate, onDelete }: {
  clip: DirectorActorActionClip; locked: boolean; onSave: (patch: Partial<DirectorActorActionClip>) => void
  onSnapshot: () => void; onDuplicate: () => void; onDelete: () => void
}) {
  const [draft, setDraft] = useState(clip)
  const [open, setOpen] = useState(false)
  const field = (label: string, key: 'start' | 'end' | 'speed' | 'intensity' | 'blendIn', min: number, max: number, step: number) => (
    <label className="director-action-field"><span>{label}</span><InputNumber aria-label={label} min={min} max={max} step={step}
      precision={key === 'start' || key === 'end' ? 2 : undefined} disabled={locked} value={draft[key]}
      onChange={value => { if (value !== null) setDraft(current => ({ ...current, [key]: value })) }} /></label>
  )
  return <section className="director-action-form" aria-label="Action clip settings">
    <div className="director-action-field director-action-field--wide"><span>Action type</span>
      <StudioCanvasDropdownPopover open={open && !locked} onOpenChange={setOpen} placement="topLeft" autoAdjustOverflow
        ariaLabel="Action type" items={clip.action === 'imported' ? [{ key: 'imported', label: clip.assetName ?? 'Import action' }, ...DIRECTOR_ACTOR_ACTIONS] : DIRECTOR_ACTOR_ACTIONS} activeKey={draft.action}
        onSelect={key => setDraft(current => ({ ...current, action: key as DirectorActorAction, assetId: key === 'imported' ? clip.assetId : undefined, assetName: key === 'imported' ? clip.assetName : undefined, motion: key === 'imported' ? clip.motion : undefined }))}
        trigger={<StudioPanelSelectTrigger label={draft.assetName ?? directorActionLabel(draft.action)} ariaLabel="Action type" disabled={locked} />} />
    </div>
    {field('Start time (s)', 'start', 0, 86400, 1 / 30)}
    {field('End time (s)', 'end', 1 / 30, 86400, 1 / 30)}
    {field('Speed', 'speed', .25, 3, .25)}
    {field('Amplitude', 'intensity', 0, 1, .1)}
    {field('Blend in (s)', 'blendIn', 0, 2, .05)}
    <div className="director-action-form__actions">
      <StudioCanvasTooltip title={locked ? 'Unlock the character to edit actions' : 'Save action type, timing and performance'}>
        <Button size="small" type="primary" aria-label="Save clip" disabled={locked} onClick={() => onSave(draft)}>Save clip</Button>
      </StudioCanvasTooltip>
      <StudioCanvasTooltip title="Copy to end of sequence"><Button size="small" icon={<CopyOutlined />} aria-label="Duplicate action clip" disabled={locked} onClick={onDuplicate} /></StudioCanvasTooltip>
      <StudioCanvasTooltip title="Delete this clip; keeps path and pose tracks"><Button size="small" danger icon={<DeleteOutlined />} aria-label="Delete action clip" disabled={locked} onClick={onDelete} /></StudioCanvasTooltip>
    </div>
    <Button className="director-action-form__snapshot" size="small" disabled={locked} onClick={onSnapshot}>Record custom action from current pose</Button>
  </section>
}

export function DirectorActorActionDialog({ scene, clipId, onChange, onClose }: {
  scene: DirectorSceneData; clipId?: string; onChange: (scene: DirectorSceneData) => void; onClose: () => void
}) {
  const clip = scene.timeline?.actionClips?.find(item => item.id === clipId)
  const actor = scene.objects.find(object => object.id === clip?.actorId && object.kind === 'actor')
  return <Modal open={Boolean(clip && actor)} title={`${actor?.name ?? 'Character'} · action choreography`}
    className="create-flow-modal director-action-modal" centered width={540} footer={null} onCancel={onClose} destroyOnHidden>
    {clip && actor ? <DirectorActorActionsPanel key={clip.id} scene={scene} actorId={actor.id} initialClipId={clip.id} onChange={onChange} /> : null}
  </Modal>
}
