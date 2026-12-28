'use client'

import { App } from 'antd'
import type { DirectorActorActionClip, DirectorSceneData } from '@/types/studio'
import { directorActionLabel, updateDirectorActorAction } from '@/utils/studio/directorActorActions'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'
import { DirectorTimelineClip } from './DirectorTimelineClip'

export function DirectorActionTimelineClip({ scene, clip, pixelsPerSecond, onChange, onSelect }: {
  scene: DirectorSceneData; clip: DirectorActorActionClip; pixelsPerSecond: number
  onChange: (scene: DirectorSceneData) => void; onSelect: () => void
}) {
  const { message } = App.useApp()
  const locked = scene.objects.find(object => object.id === clip.actorId)?.locked
  const name = clip.assetName ?? directorActionLabel(clip.action)
  const interval = name + 'Action clip ' + clip.start.toFixed(2) + ' to ' + clip.end.toFixed(2) + ' sec'
  return <StudioCanvasTooltip title={locked ? interval + ' (character locked)' : interval + ' · drag to move, right edge for duration, click to edit'}>
    <DirectorTimelineClip start={clip.start} end={clip.end} scale={pixelsPerSecond} minimumDuration={1 / 30}
      label={interval} locked={locked} action onSelect={onSelect}
      onRetime={(start, end) => {
        try { onChange(updateDirectorActorAction(scene, clip.id, { start, end })) }
        catch (reason) { message.warning(reason instanceof Error ? reason.message : 'Failed to change action range') }
      }}>{name}</DirectorTimelineClip>
  </StudioCanvasTooltip>
}
