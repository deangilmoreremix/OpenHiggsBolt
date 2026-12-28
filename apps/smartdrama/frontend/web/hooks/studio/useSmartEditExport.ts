'use client'

import { useCallback, useEffect, useRef } from 'react'
import { useStudioUiStore } from '@/stores/studioUi'
import { notifySmartEdit, useStudioSmartEdit } from '@/stores/studioSmartEdit'
import { useCanvasProjectRuntime } from '@/components/studio/free/CanvasProjectRuntimeContext'
import { exportSmartEditTimeline, smartEditOutputSize, validateSmartEditExport } from '@/utils/studio/smartEditExport'
import { buildSmartEditFcpxml } from '@/utils/studio/smartEditFcpxml'
import { smartEditExportFingerprint } from '@/utils/studio/studioSmartEdit'
import { readSmartEditSourceSize, routeSmartEditCompose, smartEditDecodedClips } from '@/utils/studio/smartEditComposeRoute'
import { cancelSmartEditCompose, placeSmartEditOutput, submitSmartEditCompose, syncSmartEditComposeJobs } from '@/utils/studio/smartEditComposeJob'
import { downloadMediaFileWithToast } from '@/utils/mediaFileDownload'

function download(file: File) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a'); link.href = url; link.download = file.name
  document.body.appendChild(link); link.click(); link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
const COMPOSE_POLL_MS = 3000
const flights = new Map<string, AbortController>()

/** 服务端成片只随画布轮询：离开画布停止查询，任务本身不取消，回来后按票据继续。 */
export function useSmartEditComposeWatcher(scopeKey: string) {
  const runtime = useCanvasProjectRuntime()
  const hasTicket = useStudioUiStore((state) => state.scopeKey === scopeKey && state.nodes.some((node) => node.data.smartEdit?.compose))
  useEffect(() => {
    if (!runtime || !hasTicket) return
    let stopped = false, timer: ReturnType<typeof setTimeout> | undefined
    const tick = async () => {
      await syncSmartEditComposeJobs(runtime, scopeKey).catch(() => undefined)
      if (!stopped) timer = setTimeout(tick, COMPOSE_POLL_MS)
    }
    void tick()
    return () => { stopped = true; clearTimeout(timer) }
  }, [hasTicket, runtime, scopeKey])
}

export function useSmartEditExport(scopeKey: string) {
  const runtime = useCanvasProjectRuntime()
  const owned = useRef(new Set<string>())
  useEffect(() => {
    const keys = owned.current
    return () => { for (const key of keys) flights.get(key)?.abort(); keys.clear() }
  }, [scopeKey])
  const start = useCallback(async (nodeId: string, mode: 'local' | 'canvas' | 'fcpxml') => {
    const notify = (type: 'info' | 'success' | 'warning' | 'error', text: string) => notifySmartEdit(nodeId, type, text, scopeKey)
    const store = useStudioUiStore.getState()
    const node = store.nodes.find((item) => item.id === nodeId)
    if (!node?.data.smartEdit || store.scopeKey !== scopeKey) return
    const edit = node.data.smartEdit
    if (edit.jobId) { notify('warning', 'Editing; export later'); return }
    if (runtime && !runtime.canMutate) { notify('warning', 'Canvas can\'t export and save'); return }
    const key = `${scopeKey}:${nodeId}`
    if (flights.has(key)) { notify('warning', 'Exporting'); return }
    const size = smartEditOutputSize(node.data.generationOptions?.aspectRatio)
    if (mode === 'fcpxml') {
      try {
        const xml = buildSmartEditFcpxml(edit.timeline, { projectName: node.data.title, ...size, fps: 30, hiddenTracks: edit.hiddenTracks, baseUrl: window.location.href })
        download(new File([xml], `${node.data.title.replace(/[<>:"/\\|?*]/g, '_')}.fcpxml`, { type: 'application/xml' }))
        notify('info', 'Project doesn\'t package media; transitions, text animation and import differences are noted in XML comments, check in DaVinci.')
      } catch (error) { notify('error', error instanceof Error ? error.message : 'Export failed') }
      return
    }
    if (!runtime) { notify('error', 'Canvas upload not available here; export from a saved free canvas project'); return }
    try { validateSmartEditExport(edit.timeline) } catch (error) { notify('error', error instanceof Error ? error.message : 'Export failed'); return }
    const controller = new AbortController()
    flights.set(key, controller); owned.current.add(key)
    const progress = (value?: number) => useStudioSmartEdit.setState((state) => {
      const next = { ...state.exportProgress }
      if (value === undefined) delete next[key]; else next[key] = value
      return { exportProgress: next }
    })
    progress(0)
    let release: (() => Promise<void>) | undefined
    let renewal: ReturnType<typeof setInterval> | undefined
    try {
      const fingerprint = smartEditExportFingerprint(edit, node.data.generationOptions?.aspectRatio)
      const current = () => {
        controller.signal.throwIfAborted()
        const latest = useStudioUiStore.getState()
        const target = latest.nodes.find((item) => item.id === nodeId)
        if (latest.scopeKey !== scopeKey || !target?.data.smartEdit) throw new Error('Canvas or edit node switched; export not written back')
        if (smartEditExportFingerprint(target.data.smartEdit, target.data.generationOptions?.aspectRatio) !== fingerprint) throw new Error('Timeline changed; export again. Original not overwritten')
        return target
      }
      const clips = smartEditDecodedClips(edit.timeline, edit.hiddenTracks)
      const sizes = new Map<string, number | null | undefined>()
      const missing = new Set<string>()
      for (const clip of clips) {
        const resourceId = clip.sourceResourceId
        const bytes = resourceId ? runtime.resourceById(resourceId)?.fileSize : null
        if (resourceId && typeof bytes === 'number' && Number.isSafeInteger(bytes) && bytes > 0) sizes.set(resourceId, bytes)
        else missing.add(clip.sourceUrl)
      }
      const sourceSizes = new Map(await Promise.all([...missing].map(async (url) =>
        [url, await readSmartEditSourceSize(url, controller.signal)] as const)))
      current()
      const route = routeSmartEditCompose({ timeline: edit.timeline, hiddenTracks: edit.hiddenTracks,
        fileSizeByResourceId: sizes, fileSizeBySourceUrl: sourceSizes })
      if (route.route === 'server') {
        if (edit.compose) throw new Error('This node has an unfinished render')
        try {
          await submitSmartEditCompose(runtime, scopeKey, nodeId, mode)
          notify('info', 'Large assets sent to server; closing doesn\'t stop it, check progress later')
        } catch (error) {
          const detail = error instanceof Error ? error.message : ''
          if (!/接口不存在|endpoint not found|404/i.test(detail)) throw error
          throw new Error(route.reason === 'over-limit'
            ? 'Assets over 500 MB can\'t be server-rendered here; export FCPXML'
            : 'Unknown asset size; reselect assets or export FCPXML')
        }
        return
      }
      const lease = await runtime.acquireNodeEditLease(nodeId)
      release = lease?.release
      let renewing = false
      if (lease) renewal = setInterval(() => {
        if (renewing) return
        renewing = true
        void lease.renew().catch(() => controller.abort()).finally(() => { renewing = false })
      }, 5000)
      current()
      const file = await exportSmartEditTimeline(edit.timeline, { signal: controller.signal, onProgress: (value) => progress(Math.round(value * 0.9)), name: node.data.title, ...size, hiddenTracks: edit.hiddenTracks })
      current(); progress(92)
      const resource = await runtime.uploadResource(file, 'VIDEO')
      current()
      placeSmartEditOutput(nodeId, mode, { resourceId: String(resource.resourceId), resourceUrl: resource.resourceUrl }, edit)
      progress(100)
      if (mode === 'local') download(file)
      await runtime.saveNow()
      notify('success', mode === 'canvas' ? 'Final video added to canvas' : 'Exported and saved to the edit node')
    } catch (error) {
      if (controller.signal.aborted) notify('info', 'Export canceled')
      else notify('error', error instanceof Error ? error.message : 'Export failed; original not overwritten')
    } finally { clearInterval(renewal); await release?.().catch(() => undefined); flights.delete(key); owned.current.delete(key); progress() }
  }, [runtime, scopeKey])
  const cancel = useCallback((nodeId: string) => {
    const local = flights.get(`${scopeKey}:${nodeId}`)
    if (local) { local.abort(); return }
    if (runtime) void cancelSmartEditCompose(runtime, scopeKey, nodeId).catch((error: unknown) => notifySmartEdit(nodeId, 'error', error instanceof Error ? error.message : 'Cancel failed, retry', scopeKey))
  }, [runtime, scopeKey])
  const downloadLast = useCallback((nodeId: string) => {
    const node = useStudioUiStore.getState().nodes.find((item) => item.id === nodeId)
    const result = node?.data.smartEdit?.composeDownload
    if (result) void downloadMediaFileWithToast(result.resourceUrl, `${node.data.title}.mp4`, 'Final video')
  }, [])
  return { start, cancel, downloadLast }
}
