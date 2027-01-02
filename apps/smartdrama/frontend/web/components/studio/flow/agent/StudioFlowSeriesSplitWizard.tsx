'use client'

import { useRef, useState } from 'react'
import { Alert, Button, Input, Modal, message } from 'antd'
import { CloudUploadOutlined } from '@ant-design/icons'
import type { ScriptSplitPreviewVO } from '@/types/business-api'
import { useCreationStore } from '@/stores/creation'
import { useScriptLimits } from '@/hooks/useScriptLimits'
import { plainPureTextCharCount } from '@/utils/htmlPlain'
import {
  userScriptSplitConfirm,
  userScriptSplitPreview
} from '@/utils/businessApi'
import { assertScriptPlainTextFile, validateScriptUploadFile } from '@/utils/scriptFileUpload'

const MAX_SCRIPT_BYTES = 10 * 1024 * 1024

export function StudioFlowSeriesSplitWizard({
  open,
  projectId,
  onOpenChange,
  onCompleted,
  markFlowEntered = true
}: {
  open: boolean
  projectId: number
  onOpenChange: (open: boolean) => void
  onCompleted?: () => void
  markFlowEntered?: boolean
}) {
  const limits = useScriptLimits(open)
  const busy = useRef(false)
  const [validationError, setValidationError] = useState('')
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [episodeKeyword, setEpisodeKeyword] = useState('Episode 1')
  const [scriptText, setScriptText] = useState('')
  const [previewData, setPreviewData] = useState<ScriptSplitPreviewVO | null>(null)
  const [parsing, setParsing] = useState(false)
  const [confirming, setConfirming] = useState(false)

  const reset = () => {
    setValidationError('')
    setPendingFile(null)
    setEpisodeKeyword('Episode 1')
    setScriptText('')
    setPreviewData(null)
    setParsing(false)
    setConfirming(false)
  }

  const assignFile = (file: File | undefined) => {
    if (!file) return
    const formatError = validateScriptUploadFile(file)
    if (formatError) {
      message.warning(formatError)
      return
    }
    if (file.size > MAX_SCRIPT_BYTES) {
      message.warning('File too large, choose a smaller txt file')
      return
    }
    setValidationError('')
    setPendingFile(file)
    setPreviewData(null)
    setScriptText('')
  }

  const onPreviewSplit = async () => {
    const file = pendingFile
    if (!file || !limits || busy.current) return
    busy.current = true
    setValidationError('')
    setParsing(true)
    try {
      await assertScriptPlainTextFile(file)
      const bytes = await file.arrayBuffer()
      let text: string
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
      } catch {
        setValidationError('Unable to read the script; save the file as UTF-8 TXT.')
        return
      }
      if (!text.trim()) {
        message.error('No text could be parsed from the document; check the file')
        return
      }
      if (plainPureTextCharCount(text.replace(/<\/?br\s*\/?>/gi, '')) > limits.seriesMaxChars) {
        setValidationError('The full script exceeds ' + limits.seriesMaxChars.toLocaleString('en-US') + ' characters; trim and retry.')
        return
      }
      const keyword = episodeKeyword.trim() || 'Episode 1'
      const preview = await userScriptSplitPreview({
        projectId,
        scriptText: text,
        episodeKeyword: keyword
      })
      if (!preview.totalEpisodes || !preview.items.length) {
        message.error('No episode marker recognized')
        return
      }
      const oversized = preview.items.find((item) => (item.charCount ?? 0) > limits.episodeMaxChars)
      if (oversized) {
        setValidationError('Episode ' + oversized.episodeNo + ' exceed the per-episode limit; trim and retry.')
        return
      }
      setScriptText(text)
      setEpisodeKeyword(String(preview.episodeKeyword || keyword))
      setPreviewData(preview)
    } catch (error) {
      setValidationError((error as { msg?: string; message?: string })?.msg || (error as Error)?.message || 'Episode preview failed, please try again later')
    } finally {
      busy.current = false
      setParsing(false)
    }
  }

  const onConfirmSplit = async () => {
    if (!previewData || busy.current) return
    const text = scriptText
    if (!text.trim()) {
      message.error('Script text lost, please parse again')
      return
    }
    busy.current = true
    setValidationError('')
    setConfirming(true)
    try {
      const keyword = episodeKeyword.trim() || 'Episode 1'
      const result = await userScriptSplitConfirm({
        projectId,
        scriptText: text,
        episodeKeyword: keyword,
        firstEpisodeNo: previewData.firstEpisodeNo
      })
      if (markFlowEntered) useCreationStore.getState().setSeriesFlowEnteredStoryScript(true)
      message.success('Created ' + result.totalEpisodes + ' episodes; text saved to each episode\'s script')
      onOpenChange(false)
      reset()
      onCompleted?.()
    } catch (error) {
      setValidationError((error as { msg?: string; message?: string })?.msg || (error as Error)?.message || 'Episode confirmation failed, try later')
    } finally {
      busy.current = false
      setConfirming(false)
    }
  }

  return (
    <Modal
      open={open}
      title="Upload script and split episodes"
      className="create-flow-modal"
      okText={previewData ? 'Confirm episodes' : 'Preview split'}
      cancelText="Cancel"
      confirmLoading={previewData ? confirming : parsing}
      okButtonProps={{ disabled: !pendingFile || !limits }}
      cancelButtonProps={{ disabled: parsing || confirming }}
      onCancel={() => {
        if (busy.current) return
        onOpenChange(false)
        reset()
      }}
      onOk={() => void (previewData ? onConfirmSplit() : onPreviewSplit())}
    >
      <div className="studio-flow-series-split">
        <p>Upload a UTF-8 TXT script. Text before the first heading stays in episode 1; existing series append from the next episode. Each episode heading is on its own line, e.g. "Episode 1: First meeting", with the body starting on the next line.</p>
        <p>{limits ? 'Up to ' + limits.seriesMaxChars.toLocaleString('en-US') + ' characters total, per episode up to ' + limits.episodeMaxChars.toLocaleString('en-US') + ' characters.' : 'Getting script length limit. If it doesn\'t show, close and retry.'}</p>
        <input
          ref={fileInputRef}
          type="file"
          accept=".txt,text/plain"
          hidden
          onChange={(event) => {
            assignFile(event.target.files?.[0])
            event.target.value = ''
          }}
        />
        <Button disabled={parsing || confirming} icon={<CloudUploadOutlined />} onClick={() => fileInputRef.current?.click()}>
          {pendingFile ? pendingFile.name : 'Choose script file'}
        </Button>
        <label className="studio-flow-series-split__field">
          <span>Episode marker</span>
          <Input
            value={episodeKeyword}
            placeholder="Episode 1"
            disabled={parsing || confirming}
            onChange={(event) => {
              setEpisodeKeyword(event.target.value)
              setPreviewData(null)
              setValidationError('')
            }}
          />
        </label>
        {validationError ? <Alert type="error" showIcon title={validationError} /> : null}
        {previewData ? (
          <ul className="studio-flow-series-split__preview" style={{ maxHeight: '38vh', overflowY: 'auto' }}>
            {previewData.items.map((item) => (
              <li key={item.episodeNo}>
                <strong>Page {item.episodeNo}  eps</strong>
                <span>{item.title || 'Untitled'} · {item.charCount ?? 0}  chars</span>
                {item.description ? <p>{item.description}</p> : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </Modal>
  )
}
