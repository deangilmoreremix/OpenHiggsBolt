'use client'

import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Form, Input, Modal, Select, Space, Typography } from 'antd'
import type { ApiEnvelope, BillingQuoteWire, UserModelListItem } from '@/types/business-api'
import { request } from '@/utils/api'
import { userModelListByFuncCodes } from '@/utils/business/model'
import { uploadFileToOssWithToast } from '@/utils/ossUpload'
import { audioFieldContract, audioInitialParameters, audioParameterErrors, audioParametersWithPrompt, audioSet } from '@/utils/audioModelContract'
import { validateStudioAudioAttachment } from '@/utils/studio/studioAudioInput'
import { StudioAudioCapabilityFields } from '@/components/studio/composer/StudioAudioCapabilityPanel'
import { ModelSelectDropdown } from '~/components/steps/ModelSelectDropdown'

export interface StoryboardSoundtrackSource {
  projectId: string
  episodeId: string
  storyboardId: string
  sourceRecordId: string
  url: string
}

interface SoundtrackTask {
  taskId: string
  status: string
  userMessage?: string
  errorMessage?: string
  preHoldAmount?: number
  actualCost?: number
  audioOutputs?: { mediaType?: string; ossUrl?: string; url?: string }[]
}

const endpoint = '/api/user/audio'
const funcCode = 'storyboard.video.soundtrack'
const terminal = new Set(['SUCCEEDED', 'FAILED', 'CANCELLED', 'CANCELED'])

async function post<T>(path: string, body: unknown) {
  const result = await request.post<ApiEnvelope<T>>(endpoint + path, body)
  if (!result.data) throw new Error(result.msg || 'Request returned no result')
  return result.data
}

export function StoryboardSoundtrackModal({ source, onClose }: { source: StoryboardSoundtrackSource; onClose: () => void }) {
  const [models, setModels] = useState<UserModelListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [modelCode, setModelCode] = useState('')
  const [mode, setMode] = useState('')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [prompt, setPrompt] = useState('')
  const [parameters, setParameters] = useState<Record<string, unknown>>({})
  const [task, setTask] = useState<SoundtrackTask>()
  const [quote, setQuote] = useState<BillingQuoteWire>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submitKey = useRef(crypto.randomUUID())
  const submitting = useRef(false)
  const selected = models.find(model => model.modelCode === modelCode)
  const capabilities = selected?.availableCapabilities?.filter(cap => cap.audio) ?? []
  const capability = capabilities.find(cap => cap.code === mode)
  const contract = capability?.audio
  const active = !!task && !terminal.has(task.status)
  const state = { ...parameters, video_url: source.url }
  const values = contract ? audioParametersWithPrompt(contract, state, prompt) : state
  const errors = contract ? audioParameterErrors(contract, values) : {}

  useEffect(() => {
    let mounted = true
    userModelListByFuncCodes([funcCode], { projectId: Number(source.projectId), episodeId: Number(source.episodeId) })
      .then(groups => {
        if (!mounted) return
        const items = groups.find(group => group.funcCode === funcCode)?.models ?? []
        setModels(items)
        const first = items[0]
        const cap = first?.availableCapabilities?.find(item => !!item.audio && item.code === first.capabilityCode)
          ?? first?.availableCapabilities?.find(item => !!item.audio)
        if (first && cap?.audio) {
          setModelCode(first.modelCode)
          setMode(cap.code)
          setParameters(audioInitialParameters(cap.audio))
        }
      }).catch(reason => { if (mounted) setError(reason instanceof Error ? reason.message : 'Failed to read models') })
      .finally(() => { if (mounted) setLoading(false) })
    return () => { mounted = false }
  }, [source.projectId, source.episodeId])

  useEffect(() => {
    if (!task?.taskId || !active) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout>
    const poll = async () => {
      try {
        const response = await post<SoundtrackTask>('/task/status', { taskId: task.taskId })
        if (cancelled) return
        setTask(response)
        if (terminal.has(response.status)) return
      } catch {
        if (cancelled) return
      }
      timer = setTimeout(poll, 3000)
    }
    timer = setTimeout(poll, 2000)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [task?.taskId, active])

  const change = (next: Record<string, unknown>) => {
    setParameters(next)
    setQuote(undefined)
    setError('')
    submitKey.current = crypto.randomUUID()
  }
  const choose = (model: string, code?: string) => {
    const item = models.find(entry => entry.modelCode === model)
    const cap = item?.availableCapabilities?.find(entry => entry.code === (code ?? item.capabilityCode) && entry.audio)
      ?? item?.availableCapabilities?.find(entry => !!entry.audio)
    setModelCode(model)
    setMode(cap?.code ?? '')
    change(cap?.audio ? audioInitialParameters(cap.audio) : {})
  }
  const execute = async (generate: boolean) => {
    if (!contract || submitting.current || active || Object.keys(errors).length) return
    submitting.current = true
    setBusy(true)
    setError('')
    const { video_url: _, ...options } = values
    const input = { projectId: source.projectId, episodeId: source.episodeId, storyboardId: source.storyboardId,
      sourceRecordId: source.sourceRecordId,
      request: { modelCode, capabilityCode: mode, parameters: options, requestKey: submitKey.current } }
    try {
      if (generate) {
        setTask(await post<SoundtrackTask>('/storyboard/soundtrack/generate', input))
        submitKey.current = crypto.randomUUID()
      } else {
        setQuote(await post<BillingQuoteWire>('/storyboard/soundtrack/quote', input))
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Video dubbing request failed')
    } finally {
      setBusy(false)
      submitting.current = false
    }
  }
  const video = task?.audioOutputs?.find(output => output.mediaType === 'VIDEO')
  const result = video?.ossUrl || video?.url
  const disabled = busy || active
  const invalid = !contract || Object.keys(errors).length > 0
  return <Modal title="Video dubbing and redubbing" open onCancel={onClose} width={640}
    footer={[<Button key="close" onClick={onClose}>Close</Button>,
      <Button key="quote" disabled={invalid || disabled} onClick={() => void execute(false)}>Get quote</Button>,
      <Button key="submit" type="primary" loading={busy} disabled={invalid || disabled || !quote}
        onClick={() => void execute(true)}>Generate</Button>]}>
    <Form layout="vertical" disabled={disabled}>
      <Form.Item label="Model">
        {models.length ? <ModelSelectDropdown value={{ id: modelCode, name: selected?.modelName ?? '' }}
          options={models.map(model => ({ id: model.modelCode, name: model.modelName }))} expanded={pickerOpen}
          onToggle={() => setPickerOpen(open => !disabled && !open)} onClose={() => setPickerOpen(false)}
          onSelect={option => { setPickerOpen(false); choose(option.id) }} />
          : <Typography.Text type="secondary">{loading ? 'Reading models' : 'No models available'}</Typography.Text>}
      </Form.Item>
      <Form.Item label="Capability">
        <Select aria-label="Capability" value={mode || undefined}
          options={capabilities.map(cap => ({ value: cap.code, label: cap.code === 'video_to_music' ? 'Video dubbing' : cap.label || cap.code }))}
          onChange={code => choose(modelCode, code)} />
      </Form.Item>
      {contract?.promptPath && <Form.Item label="Dubbing description" validateStatus={errors[contract.promptPath] ? 'error' : undefined}
        help={errors[contract.promptPath]}><Input.TextArea aria-label="Dubbing description" rows={3} value={prompt} onChange={event => {
          setPrompt(event.target.value)
          change(parameters)
        }} /></Form.Item>}
      {contract && <StudioAudioCapabilityFields contract={{ ...contract, managedFields: [...contract.managedFields, 'video_url'] }}
        value={values} errors={errors} onChange={change} disabled={disabled} onUpload={async (path, file) => {
          const rule = audioFieldContract(contract, path)
          if (!rule) throw new Error('Choose a valid asset type')
          validateStudioAudioAttachment(file, rule)
          setBusy(true)
          try {
            const url = await uploadFileToOssWithToast(file)
            if (!url) throw new Error('Attachment upload failed')
            change(audioSet(parameters, path, url))
          } finally {
            setBusy(false)
          }
        }} />}
    </Form>
    <Space direction="vertical" size="small" style={{ width: '100%' }}>
      {quote && <Typography.Text>Estimated hold {quote.preHoldAmount ?? quote.amount} Credits</Typography.Text>}
      {error && <Alert type="error" showIcon message={error} />}
      {active && <Alert type="info" showIcon message={`Processing · task ${task.taskId}`} />}
      {task && terminal.has(task.status) && task.status !== 'SUCCEEDED' &&
        <Alert type="error" showIcon message={task.userMessage || task.errorMessage || 'Video dubbing incomplete'} />}
      {result && <video controls src={result} style={{ width: '100%', maxHeight: 300 }} />}
      {task?.status === 'SUCCEEDED' && task.actualCost != null &&
        <Typography.Text>Actual charge {task.actualCost} Credits</Typography.Text>}
    </Space>
  </Modal>
}
