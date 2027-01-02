import { useStudioCanvasModelsByFunc } from '@/hooks/studio/useStudioCatalog'
import { useCanvasProjectRuntime } from '@/components/studio/free/CanvasProjectRuntimeContext'
import { modelSupportsCapability } from '@/utils/modelCapability'

/**
 * Canvas video tools that no model is connected to, so their menu entries can say so instead of failing on use.
 * Asks the same model pools the tools submit with: connecting a model in the admin console enables them again.
 * A tool counts as connected while its pool is loading or could not be read.
 */
export function useUnconnectedVideoTools() {
  const runtime = useCanvasProjectRuntime()
  const projectId = String(runtime?.project?.projectId ?? '')
  const enabled = Boolean(runtime && projectId)
  const pools = {
    subtitles: [useStudioCanvasModelsByFunc('video_subtitle_remove', projectId, enabled), 'video_subtitle_remove'],
    depth: [useStudioCanvasModelsByFunc('video_depth_map', projectId, enabled), 'video_depth_map'],
    voices: [useStudioCanvasModelsByFunc('audio_voice_separation', projectId, enabled), 'voice_only'],
    reshoot: [useStudioCanvasModelsByFunc('canvas.video.reshoot', projectId, enabled), 'video_edit'],
    extend: [useStudioCanvasModelsByFunc('canvas.video.continue', projectId, enabled), 'video_extend'],
    subject: [useStudioCanvasModelsByFunc('canvas.video.subject_edit', projectId, enabled), 'video_edit'],
    portrait: [useStudioCanvasModelsByFunc('video_portrait_segmentation', projectId, enabled), 'portrait_foreground']
  } as const
  return Object.fromEntries(Object.entries(pools).map(([name, [pool, capability]]) =>
    [name, enabled && !pool.loading && !pool.error && !pool.data.some((model) => modelSupportsCapability(model, capability))]
  )) as Record<keyof typeof pools, boolean>
}
