'use client'

import { directorActorHeight } from '@/utils/studio/directorSceneUnits'
import { StudioCanvasDropdownPopover } from '@/components/studio/canvas/StudioCanvasDropdownMenu'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'
import { StudioPanelSelectTrigger } from '@/components/studio/composer/StudioPanelSelectTrigger'
import { useState } from 'react'
import { App, Button, ColorPicker, InputNumber, Select, Switch } from 'antd'
import { Vector3 } from 'three'
import type {
  DirectorSceneData,
  DirectorActorMeta,
  DirectorPathClip,
  DirectorTransformTuple as Vec,
} from '@/types/studio'
import { directorAnchor } from '@/utils/studio/directorFollowConstraints'
import { applyDirectorTimelineAt, normalizeDirectorTimeline } from '@/utils/studio/directorTimeline'
import { studioId } from '@/utils/studio/studioGraph'
import { useDirectorPlaybackStore } from './directorPlaybackStore'

export function DirectorPrevizInspector({
  scene,
  selectedId,
  onChange: onSceneChange,
  variant = 'auto',
}: {
  scene: DirectorSceneData
  selectedId: string | null
  onChange: (s: DirectorSceneData) => void
  /** auto：按选中项渲染；embedded：供属性页内嵌（角色运动 / 镜头跟拍） */
  variant?: 'auto' | 'actor-motion' | 'camera-follow'
}) {
  const { message } = App.useApp()
  const [target, setTarget] = useState<string>()
  const [legacyMotionOpen, setLegacyMotionOpen] = useState(false)
  const [kind, setKind] = useState<DirectorPathClip['kind']>('follow_relative')
  const [anchor, setAnchor] = useState<'origin' | 'chest' | 'head'>('chest')
  const [continuous, setContinuous] = useState(true)
  const object = scene.objects.find((o) => o.id === selectedId)
  const bookmark = scene.cameraBookmarks?.find((b) => b.id === selectedId)
  const camera = selectedId === 'main-camera' ? scene.camera : bookmark?.camera
  const onChange = (next: DirectorSceneData) => {
    if (!object?.locked && !bookmark?.locked && !(selectedId === 'main-camera' && scene.mainCameraLocked))
      onSceneChange(next)
  }
  const actors = scene.objects.filter((o) => o.kind === 'actor')
  const addFollow = () => {
    const actor = actors.find((a) => a.id === target)
    if (!actor || !camera) {
      message.warning('Choose a character to follow')
      return
    }
    const timeline = normalizeDirectorTimeline(scene.timeline),
      start = useDirectorPlaybackStore.getState().playhead,
      end = Math.max(start + 0.2, Math.min(timeline.duration, start + 3))
    const paths = timeline.pathClips ?? []
    const existing = paths.find((c) => c.targetId === selectedId && c.start < end && c.end > start)
    if (existing && !(kind === 'follow_track' && existing.kind === 'path')) {
      message.warning('This period already has a path or follow; adjust the range')
      return
    }
    const evaluated = applyDirectorTimelineAt(scene, start).objects.find((o) => o.id === actor.id)!
    const offset = new Vector3(...camera.position)
      .sub(new Vector3(...directorAnchor(evaluated, anchor)))
      .applyAxisAngle(new Vector3(0, 1, 0), -evaluated.transform.rotation[1])
      .toArray()
    const point = { position: camera.position, lookAt: camera.target, fov: camera.fov }
    const clip: DirectorPathClip = {
      id: existing?.id ?? studioId('follow'),
      kind,
      targetKind: 'camera',
      targetId: selectedId!,
      start: existing?.start ?? start,
      end: existing?.end ?? end,
      waypoints: existing?.waypoints ?? [
        { ...point, id: studioId('wp'), time: start },
        { ...point, id: studioId('wp'), time: end },
      ],
      follow: {
        targetObjectId: actor.id,
        offset,
        anchor,
        continuousLookAt: kind === 'follow_static' || continuous,
        lockedPosition: camera.position,
      },
      createdAt: new Date().toISOString(),
    }
    onChange({
      ...scene,
      timeline: {
        ...timeline,
        duration: Math.max(timeline.duration, end),
        pathClips: [...paths.filter((c) => c.id !== clip.id), clip],
      },
    })
  }

  const showActor = variant === 'actor-motion' || (variant === 'auto' && object?.kind === 'actor')
  const showCamera = variant === 'camera-follow' || (variant === 'auto' && Boolean(camera) && object?.kind !== 'actor')
  const showLight = variant === 'auto' && Boolean(scene.lights.find((l) => l.id === selectedId))

  if (showActor && object?.kind === 'actor') {
    const meta: DirectorActorMeta = object.actorMeta ?? {
      heightMeters: directorActorHeight(object),
      locomotion: 'idle' as const,
      identifyColor: object.color,
    }
    const update = (patch: Partial<typeof meta>) =>
      onChange({
        ...scene,
        objects: scene.objects.map((o) =>
          o.id === object.id
            ? {
                ...o,
                actorMeta: { ...meta, ...patch },
                ...(patch.heightMeters
                  ? {
                      transform: {
                        ...o.transform,
                        scale: o.transform.scale.map((v) => (v * patch.heightMeters!) / directorActorHeight(o)) as Vec,
                      },
                    }
                  : {}),
                ...(patch.identifyColor ? { color: patch.identifyColor } : {}),
              }
            : o,
        ),
      })
    const moving = (scene.timeline?.pathClips ?? []).some(
      (c) =>
        c.targetId === object.id &&
        c.waypoints.some((p) => new Vector3(...p.position).distanceTo(new Vector3(...c.waypoints[0].position)) > 0.5),
    )
    return (
      <section className="director-control-section director-control-section--flat" aria-label="Motion semantics">
        <div className="director-section-title"><strong>Motion semantics</strong></div>
        <label className="director-field">
          <span>Body type</span>
          <Select
            aria-label="Body type"
            size="small"
            disabled={object.locked}
            value={meta.bodyPreset ?? 'Standard character'}
            options={['Standard character', 'Slim', 'Broad'].map((value) => ({ value, label: value }))}
            onChange={(bodyPreset) => {
              const oldWidth = ['宽厚', 'Broad'].includes(String(meta.bodyPreset)) ? 1.15 : ['纤细', 'Slim'].includes(String(meta.bodyPreset)) ? 0.9 : 1
              const width = ['宽厚', 'Broad'].includes(String(bodyPreset)) ? 1.15 : ['纤细', 'Slim'].includes(String(bodyPreset)) ? 0.9 : 1
              onChange({
                ...scene,
                objects: scene.objects.map((o) =>
                  o.id === object.id
                    ? {
                        ...o,
                        actorMeta: { ...meta, bodyPreset },
                        transform: {
                          ...o.transform,
                          scale: [
                            (o.transform.scale[0] * width) / oldWidth,
                            o.transform.scale[1],
                            (o.transform.scale[2] * width) / oldWidth,
                          ],
                        },
                      }
                    : o,
                ),
              })
            }}
          />
        </label>
        <label className="director-field">
          <span>Height (m)</span>
          <InputNumber
            size="small"
            min={0.8}
            max={2.2}
            step={0.05}
            disabled={object.locked}
            value={directorActorHeight(object)}
            onChange={(v) => v !== null && update({ heightMeters: v })}
          />
        </label>
        <div className="director-field">
          <span>Default without clips</span>
          <StudioCanvasDropdownPopover open={legacyMotionOpen && !object.locked && !scene.timeline?.actionClips?.some(clip => clip.actorId === object.id)}
            onOpenChange={setLegacyMotionOpen} placement="topRight" autoAdjustOverflow ariaLabel="Default action with no clip"
            activeKey={meta.locomotion} items={[{ key: 'idle', label: 'Stand' }, { key: 'walk', label: 'Walk' }, { key: 'run', label: 'Run' }]}
            onSelect={key => update({ locomotion: key as DirectorActorMeta['locomotion'] })}
            trigger={<StudioCanvasTooltip title={object.locked ? 'Unlock the character first' : scene.timeline?.actionClips?.some(clip => clip.actorId === object.id)
              ? 'Segmented actions exist; edit on the Action page' : 'Default gait for legacy paths; use the Action page for segments'}>
              <StudioPanelSelectTrigger className="director-legacy-motion" ariaLabel="Default action with no clip"
                label={meta.locomotion === 'run' ? 'Run' : meta.locomotion === 'walk' ? 'Walk' : 'Stand'}
                disabled={Boolean(object.locked || scene.timeline?.actionClips?.some(clip => clip.actorId === object.id))} />
            </StudioCanvasTooltip>} />
        </div>
        <label className="director-field">
          <span>Marker color</span>
          <ColorPicker
            size="small"
            disabled={object.locked}
            value={meta.identifyColor}
            onChangeComplete={(v) => update({ identifyColor: v.toHexString() })}
          />
        </label>
        {moving && meta.locomotion === 'idle' && !scene.timeline?.actionClips?.some(clip => clip.actorId === object.id) ? (
          <p className="director-field__hint" role="status">The path only moves position. Use the Action page to add walk, run or other performance.</p>
        ) : null}
      </section>
    )
  }

  const light = scene.lights.find((l) => l.id === selectedId)
  if (showLight && light) {
    return (
      <section className="director-control-section director-control-section--flat" aria-label="Lighting">
        <div className="director-section-title"><strong>{light.name}</strong></div>
        <label className="director-field">
          Enable
          <Switch
            size="small"
            checked={light.enabled}
            onChange={(enabled) =>
              onChange({ ...scene, lights: scene.lights.map((l) => (l.id === light.id ? { ...l, enabled } : l)) })
            }
          />
        </label>
        <label className="director-field">
          Intensity
          <InputNumber
            size="small"
            min={0}
            max={20}
            step={0.1}
            value={light.intensity}
            onChange={(intensity) =>
              intensity !== null &&
              onChange({ ...scene, lights: scene.lights.map((l) => (l.id === light.id ? { ...l, intensity } : l)) })
            }
          />
        </label>
      </section>
    )
  }

  if (!showCamera || !camera) return null

  const cameraLocked = Boolean(bookmark?.locked || (selectedId === 'main-camera' && scene.mainCameraLocked))

  return (
    <section
      className={`director-control-section director-control-section--flat${cameraLocked ? ' is-locked' : ''}`}
      aria-label="Follow"
    >
      <div className="director-section-title"><strong>Follow</strong></div>
      <label className="director-field">
        <span>Follow character</span>
        <Select
          aria-label="Target character"
          size="small"
          placeholder="Choose character"
          disabled={cameraLocked}
          value={target}
          onChange={setTarget}
          options={actors.map((a) => ({ value: a.id, label: a.name }))}
        />
      </label>
      <label className="director-field">
        <span>Follow mode</span>
        <Select
          aria-label="Follow mode"
          size="small"
          disabled={cameraLocked}
          value={kind}
          onChange={setKind}
          options={[
            { value: 'follow_relative', label: 'Relative position' },
            { value: 'follow_track', label: 'Path follow' },
            { value: 'follow_static', label: 'Fixed-point follow' },
          ]}
        />
      </label>
      <label className="director-field">
        <span>Follow anchor</span>
        <Select
          aria-label="Follow anchor"
          size="small"
          disabled={cameraLocked}
          value={anchor}
          onChange={setAnchor}
          options={[
            { value: 'origin', label: 'Origin' },
            { value: 'chest', label: 'Chest' },
            { value: 'head', label: 'Head' },
          ]}
        />
      </label>
      <label className="director-field">
        <span>Keep looking at</span>
        <Switch
          size="small"
          checked={kind === 'follow_static' || continuous}
          disabled={cameraLocked || kind === 'follow_static'}
          onChange={setContinuous}
        />
      </label>
      <Button block size="small" type="primary" disabled={cameraLocked} onClick={addFollow}>Add follow clip</Button>
    </section>
  )
}
