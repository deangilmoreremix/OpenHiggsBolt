'use client'

import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { LoadingOutlined, UploadOutlined } from '@ant-design/icons'
import { message } from 'antd'
import { apiErrorMessage } from '@/utils/apiError'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'
import { StudioChromeIcon } from '@/components/studio/theme/StudioChromeIcon'
import { useStudioUiStore } from '@/stores/studioUi'
import type { StudioCanvasNode, StudioComposerRef } from '@/types/studio'
import { uploadImageToOssWithToast, uploadVideoToOssWithToast } from '@/utils/ossUpload'
import { appendComposerRefInstance, replaceStudioVideoReference } from '@/utils/studio/studioComposerRefs'
import { useCanvasProjectRuntime } from '@/components/studio/free/CanvasProjectRuntimeContext'

export function StudioComposerUploadButton({ node, replaceRef }: {
  node: StudioCanvasNode
  replaceRef?: Pick<StudioComposerRef, 'id' | 'assetId' | 'previewUrl'>
}) {
  const canvasRuntime = useCanvasProjectRuntime()
  const disabledReason = canvasRuntime?.attachmentUploadDisabledReason ?? ''
  const inputRef = useRef<HTMLInputElement>(null)
  const inFlight = useRef(false)
  const mounted = useRef(true)
  const updateNodeData = useStudioUiStore((state) => state.updateNodeData)
  const [progress, setProgress] = useState<number | null>(null)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const accept = replaceRef ? 'image/jpeg,image/png,image/webp' : node.data.kind === 'video'
    ? 'image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime'
    : node.data.kind === 'image'
      ? 'image/jpeg,image/png,image/webp'
      : '.txt,.md,.markdown,text/plain,text/markdown'

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || inFlight.current || disabledReason) return
    const scopeKey = useStudioUiStore.getState().scopeKey
    const targetId = node.id, targetKind = node.data.kind
    const currentTarget = () => {
      const store = useStudioUiStore.getState()
      return store.scopeKey === scopeKey ? store.nodes.find(item => item.id === targetId && item.data.kind === targetKind) : undefined
    }
    inFlight.current = true
    setProgress(0)
    try {
      if (targetKind !== 'image' && targetKind !== 'video') {
        if (canvasRuntime && targetKind === 'text') {
          await canvasRuntime.importNodeText(targetId, file)
        } else {
          if (file.size > 2 * 1024 * 1024) throw new Error('Text files cannot exceed 2MB')
          const content = (await file.text()).trim()
          if (!content) throw new Error('The file has no importable text')
          const target = currentTarget()
          if (!target) return
          if (target.data.prompt !== node.data.prompt || target.data.documentContent !== node.data.documentContent) {
            throw new Error('Text was modified; import didn\'t overwrite it, import again')
          }
          if (canvasRuntime) updateNodeData(targetId, { documentContent: content, mediaKind: 'text', status: 'success' })
          else {
            const existing = target.data.status === 'empty' ? '' : target.data.prompt
            const prompt = `${existing}\n${content}`.trim()
            updateNodeData(targetId, { prompt, resultSummary: prompt, mediaKind: 'text', status: 'success' })
          }
        }
        return
      }
      const mediaKind = file.type.startsWith('video/') ? 'video' : 'image'
      const resource = canvasRuntime
        ? await canvasRuntime.uploadResource(file, mediaKind === 'video' ? 'VIDEO' : 'IMAGE')
        : null
      const reportProgress = (value: number) => { if (mounted.current && currentTarget()) setProgress(value) }
      const previewUrl = canvasRuntime ? resource?.resourceUrl : (mediaKind === 'video'
        ? await uploadVideoToOssWithToast(file, reportProgress)
        : await uploadImageToOssWithToast(file, reportProgress))
      if (!previewUrl) throw new Error('Upload returned no valid URL, please retry')
      const target = currentTarget()
      if (!target) return
      const base: Omit<StudioComposerRef, 'id'> = {
        kind: 'upload',
        ...(resource ? { assetId: String(resource.resourceId) } : {}),
        title: file.name,
        mediaKind,
        previewUrl,
        sourceKey: `upload:${file.name}:${file.lastModified}`,
        channel: 'attachment'
      }
      if (replaceRef) {
        const refs = target.data.composerRefs ?? []
        const previous = refs.find(ref => ref.id === replaceRef.id)
        if (!previous || previous.nodeId || previous.assetId !== replaceRef.assetId
          || previous.previewUrl !== replaceRef.previewUrl) {
          throw new Error('This reference changed, choose again')
        }
        updateNodeData(target.id, {
          composerRefs: refs.map(ref => ref === previous ? { ...ref, ...base } : ref),
          ...(resource ? { canvasResourceIds: [...new Set([
            ...(target.data.canvasResourceIds ?? []).map(String), String(resource.resourceId)
          ])] } : {})
        })
      } else {
        // Merge with the current refs/options, including edits made during upload.
        const appended = appendComposerRefInstance(target.data.composerRefs, base)
        const attachment = targetKind === 'video'
          ? replaceStudioVideoReference(appended.refs, target.data.generationOptions ?? {}, appended.ref)
          : { composerRefs: appended.refs }
        updateNodeData(targetId, {
          ...attachment,
          ...(resource ? { canvasResourceIds: [...new Set([...(target.data.canvasResourceIds ?? []).map(String), String(resource.resourceId)])] } : {})
        })
      }
      if (canvasRuntime) {
        try { await canvasRuntime.saveNow() }
        catch (error) { throw new Error(`Asset uploaded, canvas save failed: ${apiErrorMessage(error, 'retry saving')}`) }
      }
    } catch (error: unknown) {
      if (currentTarget()) message.error((error as Error)?.message || 'Asset upload failed')
    } finally {
      inFlight.current = false
      if (mounted.current) setProgress(null)
    }
  }

  return (
    <>
      {replaceRef ? <button type="button"
        disabled={progress !== null || Boolean(disabledReason)}
        onClick={() => inputRef.current?.click()}>{progress == null ? 'Change reference' : 'Uploading…'}</button> :
      <StudioCanvasTooltip title={disabledReason || (progress == null ? 'Upload asset' : `Uploading ${Math.round(progress)}%`)}>
        <button type="button" className="studio-composer__upload" disabled={progress !== null || Boolean(disabledReason)} onClick={() => inputRef.current?.click()} aria-label="Upload asset">
          {progress == null ? <StudioChromeIcon name="upload" fallback={<UploadOutlined />} /> : <LoadingOutlined spin />}
        </button>
      </StudioCanvasTooltip>}
      <input ref={inputRef} hidden type="file" accept={accept} onChange={(event) => { void handleFile(event) }} />
    </>
  )
}
