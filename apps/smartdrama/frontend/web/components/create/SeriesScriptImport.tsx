'use client'

import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent as ReactDragEvent } from 'react'
import { message } from 'antd'
import { ApartmentOutlined, CloudUploadOutlined, CloseOutlined, FileTextOutlined, LoadingOutlined } from '@ant-design/icons'
import { useScriptLimits } from '~/hooks/useScriptLimits'
import { plainPureTextCharCount } from '~/utils/htmlPlain'
import { useCreationStore } from '~/stores/creation'
import {
  creationStepAdvance,
  userScriptSplitConfirm,
  userScriptSplitPreview
} from '~/utils/businessApi'
import type { ScriptSplitConfirmVO, ScriptSplitPreviewVO } from '~/types/business-api'
import { assertScriptPlainTextFile, validateScriptUploadFile } from '~/utils/scriptFileUpload'
import { noDataIconUrl as emptyImageIconRaw } from '~/utils/emptyImageIcon'
import { fetchUserProjectDetailOnce } from '~/utils/userProjectDetailOnce'
import { assetUrl } from '~/utils/assetUrl'
import '~/app/create/series-script-upload/series-script-upload.css'

const emptyImageIconUrl = assetUrl(emptyImageIconRaw)

const MAX_SCRIPT_BYTES = 10 * 1024 * 1024

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb >= 10 ? kb.toFixed(0) : kb.toFixed(2)}KB`
  const mb = kb / 1024
  return `${mb.toFixed(2)}MB`
}

async function readFileAsText(file: File): Promise<string> {
  const bytes = await file.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new Error('Unable to read the script; save the file as UTF-8 TXT.')
  }
}

interface SeriesScriptImportProps {
  projectId: number
  onImported: (result: ScriptSplitConfirmVO) => void
  onSkip?: () => void
  onBusyChange?: (busy: boolean) => void
}

/** 整篇剧本导入：原上传页与剧集管理共用预览、确认和并发控制。父级按项目设置 key。 */
export function SeriesScriptImport({ projectId, onImported, onSkip, onBusyChange }: SeriesScriptImportProps) {
  const operationRef = useRef(0)
  const busyRef = useRef(false)
  const mountedRef = useRef(false)
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      operationRef.current += 1
      busyRef.current = false
    }
  }, [])

  const limits = useScriptLimits()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [displayFileName, setDisplayFileName] = useState('')
  const [isDragging, setIsDragging] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [episodeKeyword, setEpisodeKeyword] = useState('Episode 1')
  const [scriptText, setScriptText] = useState('')
  const [previewData, setPreviewData] = useState<ScriptSplitPreviewVO | null>(null)
  const dragDepthRef = useRef(0)

  useEffect(() => {
    onBusyChange?.(parsing || confirming)
    return () => onBusyChange?.(false)
  }, [parsing, confirming, onBusyChange])

  const hasFile = !!pendingFile

  const fileSizeLabel = pendingFile ? formatFileSize(pendingFile.size) : ''

  function openPicker() {
    fileInputRef.current?.click()
  }

  function assignFile(file: File | undefined) {
    if (!file || !limits || busyRef.current) return
    const formatError = validateScriptUploadFile(file)
    if (formatError) {
      message.warning(formatError)
      return
    }
    if (file.size > MAX_SCRIPT_BYTES) {
      message.warning('File too large, choose a smaller txt file')
      return
    }
    setPendingFile(file)
    setDisplayFileName(file.name)
    setPreviewData(null)
    setScriptText('')
  }

  function removeFile() {
    if (busyRef.current) return
    setPendingFile(null)
    setDisplayFileName('')
    setPreviewData(null)
    setScriptText('')
  }

  function backToFile() {
    if (busyRef.current) return
    setPreviewData(null)
    setScriptText('')
  }

  function onFileChange(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target
    assignFile(input.files?.[0])
    input.value = ''
  }

  function onDragEnter(e: ReactDragEvent<HTMLDivElement>) {
    e.preventDefault()
    if (hasFile || previewData) return
    dragDepthRef.current += 1
    setIsDragging(true)
  }

  function onDragOver(e: ReactDragEvent<HTMLDivElement>) {
    e.preventDefault()
    if (hasFile || previewData) return
    setIsDragging(true)
  }

  function onDragLeave(e: ReactDragEvent<HTMLDivElement>) {
    e.preventDefault()
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
    if (dragDepthRef.current === 0) setIsDragging(false)
  }

  function onDrop(e: ReactDragEvent<HTMLDivElement>) {
    e.preventDefault()
    dragDepthRef.current = 0
    setIsDragging(false)
    if (hasFile || previewData) return
    assignFile(e.dataTransfer?.files?.[0])
  }

  async function onPreviewSplit() {
    const file = pendingFile
    if (!file || busyRef.current) return
    if (!limits) {
      message.warning('Script length limit not loaded; refresh and retry')
      return
    }
    busyRef.current = true
    const operation = ++operationRef.current
    const isCurrent = () => mountedRef.current && operationRef.current === operation
    const keyword = episodeKeyword.trim() || 'Episode 1'
    setParsing(true)
    try {
      const formatError = validateScriptUploadFile(file)
      if (formatError) {
        message.warning(formatError)
        return
      }
      try {
        await assertScriptPlainTextFile(file)
      } catch (e: unknown) {
        const err = e as { message?: string }
        if (isCurrent()) message.error(err?.message || 'Content is not text')
        return
      }

      if (!isCurrent()) return
      const detail = await fetchUserProjectDetailOnce(projectId)
      if (!isCurrent()) return
      if (detail.projectType !== 'series') {
        message.warning('Only series projects support full-script episode import')
        return
      }

      const text = await readFileAsText(file)
      if (!isCurrent()) return
      if (!text.trim()) {
        message.error('No text could be parsed from the document; check the file')
        return
      }

      if (plainPureTextCharCount(text.replace(/<\/?br\s*\/?>/gi, '')) > limits.seriesMaxChars) {
        message.error('The full script exceeds ' + limits.seriesMaxChars.toLocaleString('en-US') + ' characters; trim and retry')
        return
      }
      const preview = await userScriptSplitPreview({
        projectId,
        scriptText: text,
        episodeKeyword: keyword
      })
      if (!isCurrent()) return
      if (!preview.totalEpisodes || !preview.items.length) {
        message.error('No episode marker recognized')
        return
      }

      const oversized = preview.items.find((item) => (item.charCount ?? 0) > limits.episodeMaxChars)
      if (oversized) {
        message.error('Episode ' + oversized.episodeNo + ' exceeds the per-episode limit')
        return
      }
      setScriptText(text)
      setEpisodeKeyword(keyword)
      setPreviewData(preview)
    } catch (e: unknown) {
      const err = e as { msg?: string; message?: string }
      if (isCurrent()) message.error(err?.msg || err?.message || 'Episode preview failed, please try again later')
    } finally {
      if (isCurrent()) {
        busyRef.current = false
        setParsing(false)
      }
    }
  }

  async function onConfirmSplit() {
    if (!previewData || busyRef.current) return
    const text = scriptText
    if (!text.trim()) {
      message.error('Script text lost, please parse again')
      return
    }

    busyRef.current = true
    const operation = ++operationRef.current
    const isCurrent = () => mountedRef.current && operationRef.current === operation
    setConfirming(true)
    try {
      const keyword = episodeKeyword.trim() || 'Episode 1'
      const result = await userScriptSplitConfirm({
        projectId,
        scriptText: text,
        episodeKeyword: keyword,
        firstEpisodeNo: previewData.firstEpisodeNo
      })

      if (!isCurrent()) return
      // 入库已经成功，先清除可重复提交的预览；后续步骤更新或列表刷新不应再次导入。
      setPreviewData(null)
      setPendingFile(null)
      setScriptText('')
      const first = result.episodes?.[0]
      const firstEpisodeId = Number(first?.episodeId)
      if (useCreationStore.getState().currentProjectId === projectId && Number.isFinite(firstEpisodeId) && firstEpisodeId > 0) {
        useCreationStore
          .getState()
          .setCurrentProjectContext({ projectId, episodeId: firstEpisodeId })
      }

      try {
        await creationStepAdvance({
          projectId,
          episodeId:
            Number.isFinite(firstEpisodeId) && firstEpisodeId > 0 ? firstEpisodeId : undefined,
          completedStep: 2
        })
      } catch {
        /* 服务端未配置步骤时仍可进入分集列表 */
      }

      if (!isCurrent()) return
      useCreationStore.getState().setSeriesFlowEnteredStoryScript(true)
      message.success(`Created ${result.totalEpisodes} episodes`)
      onImported(result)
    } catch (e: unknown) {
      const err = e as { msg?: string; message?: string }
      if (isCurrent()) message.error(err?.msg || err?.message || 'Failed to import episodes, please try again later')
    } finally {
      if (isCurrent()) {
        busyRef.current = false
        setConfirming(false)
      }
    }
  }

  return (
    <div
      className={`series-script-upload${isDragging && !hasFile && !previewData ? ' is-dragging' : ''}`}
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {/* 未选择文件：空状态 */}
      {!hasFile && !previewData ? (
        <div className="series-script-upload__panel" data-onboarding="series-upload-area">
          <div className="series-script-upload__icon" aria-hidden="true">
            <img src={emptyImageIconUrl} alt="" className="empty-image-icon empty-image-icon--xl" />
          </div>
          <p className="series-script-upload__hint">
            {limits ? 'UTF-8 TXT, up to ' + limits.seriesMaxChars.toLocaleString('en-US') + ' characters total, per episode up to ' + limits.episodeMaxChars.toLocaleString('en-US') + ' characters.' : 'Getting script length limits, please wait.'}
          </p>
          <input
            ref={fileInputRef}
            type="file"
            className="series-script-upload__input"
            accept=".txt,text/plain"
            onChange={onFileChange}
          />
          <button type="button" className="series-script-upload__btn" disabled={confirming} onClick={openPicker}>
            <CloudUploadOutlined className="series-script-upload__btn-ico" />
            <span className="series-script-upload__btn-text">{confirming ? 'Updating episodes…' : 'Upload script'}</span>
          </button>
          {onSkip ? <button type="button" className="series-script-upload__skip" disabled={confirming} onClick={onSkip}>
            Skip upload, go to episode list
          </button> : null}
        </div>
      ) : !previewData ? (
        /* 已选文件：待解析 */
        <div className="series-script-upload__done">
          <header className="series-script-upload__intro">
            <span className="series-script-upload__step">Step 1 of 2</span>
            <h2>Detect episodes</h2>
            <p>Split chapters by episode headings in the script; confirm the preview before importing.</p>
          </header>
          <div className="series-script-upload__file-card">
            <div className="series-script-upload__word-badge" aria-hidden="true">
              <FileTextOutlined />
            </div>
            <div className="series-script-upload__file-info">
              <div className="series-script-upload__file-name">{displayFileName}</div>
              <div className="series-script-upload__file-meta">TXT · {fileSizeLabel}</div>
            </div>
            <button
              type="button"
              className="series-script-upload__close"
              aria-label="Remove file"
              disabled={parsing || confirming}
              onClick={removeFile}
            >
              <CloseOutlined />
            </button>
          </div>

          <label className="series-script-upload__keyword">
            <span className="series-script-upload__keyword-label">Episode marker sample</span>
            <input
              disabled={parsing || confirming}
              value={episodeKeyword}
              onChange={(e) => setEpisodeKeyword(e.target.value)}
              type="text"
              className="series-script-upload__keyword-input"
              placeholder="e.g. Episode 1"
              aria-describedby="series-script-keyword-hint"
              maxLength={50}
            />
            <span id="series-script-keyword-hint" className="series-script-upload__guide">Enter a heading as it appears in the script, e.g. "Episode 1". Leave blank for Chinese-style headings.</span>
          </label>

          <button
            type="button"
            className="series-script-upload__parse"
            data-onboarding="series-parse-result"
            disabled={parsing || confirming}
            onClick={() => void onPreviewSplit()}
          >
            {parsing ? <LoadingOutlined spin aria-hidden="true" /> : <ApartmentOutlined aria-hidden="true" />}
            {parsing ? (
              <span className="series-script-upload__parse-loading">Parsing…</span>
            ) : (
              <span>Parse script</span>
            )}
          </button>
        </div>
      ) : (
        /* 分集预览确认 */
        <div className="series-script-upload__preview">
          <div className="series-script-upload__preview-head">
            <span className="series-script-upload__step">Step 2 of 2</span>
            <h2 className="series-script-upload__preview-title">Episode preview</h2>
            <p className="series-script-upload__preview-meta">
              Total {previewData.totalEpisodes}  eps
              {previewData.totalCharCount != null ? <> · {previewData.totalCharCount}  chars</> : null}
              {previewData.episodeKeyword ? <> · marker "{previewData.episodeKeyword}"</> : null}
            </p>
          </div>

          <ul className="series-script-upload__preview-list">
            {previewData.items.map((item) => (
              <li key={item.episodeNo} className="series-script-upload__preview-item">
                <div className="series-script-upload__preview-item-title">
                  Page{item.episodeNo} eps · {item.title}
                </div>
                <div className="series-script-upload__preview-item-desc">
                  {item.description || 'No description'}
                  {item.charCount != null ? <span>({item.charCount}  chars)</span> : null}
                </div>
              </li>
            ))}
          </ul>

          <div className="series-script-upload__preview-actions">
            <button
              type="button"
              className="series-script-upload__preview-back"
              disabled={confirming}
              onClick={backToFile}
            >
              Choose again
            </button>
            <button
              type="button"
              className="series-script-upload__parse"
              disabled={confirming}
              onClick={() => void onConfirmSplit()}
            >
              {confirming ? (
                <span className="series-script-upload__parse-loading">Importing…</span>
              ) : (
                <span>Confirm episodes and import</span>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
