'use client'

// Music on the user's own MuAPI account: pick a model, see MuAPI's estimate, generate once, use the track.
import { useEffect, useRef, useState } from 'react'
import { Button, Checkbox, ConfigProvider, Input, theme } from 'antd'
import { brandAlgorithm } from '@/config/antdTheme'
import { brand } from '@/config/brand'
import type { ApiEnvelope } from '~/types/business-api'
import { request } from '~/utils/api'
import catalog from './catalog.json'
import { MuapiModelPicker } from './MuapiModelPicker'

interface MusicModel {
  id: string
  name: string
  description: string
  required: string[]
  inputs: Record<string, { type?: string; title?: string; default?: unknown }>
}
interface Task { taskId: string; status: string; ossUrl?: string; originUrl?: string; userMessage?: string; errorMessage?: string }

const models = catalog.music as unknown as MusicModel[]
const FIELDS = ['prompt', 'style', 'title', 'lyrics', 'instrumental', 'is_instrumental']
const terminal = new Set(['SUCCEEDED', 'FAILED', 'CANCELLED', 'CANCELED'])

async function post<T>(path: string, body: unknown) {
  const result = await request.post<ApiEnvelope<T>>(`/api/user/muapi/music${path}`, body)
  if (!result.data) throw new Error(result.msg || 'Request returned no result')
  return result.data
}

function formatCost(cost?: string | null) {
  if (!cost) return null
  const value = Number(cost)
  return Number.isNaN(value) ? `$${cost}` : value < 1 ? `$${value.toFixed(4)}` : `$${value.toFixed(2)}`
}

export function MuapiMusicPanel({ onUse }: { onUse: (track: { name: string; url: string }) => void }) {
  const [modelId, setModelId] = useState(models.find((m) => m.id === 'muapi-minimax-music-3.0')?.id ?? models[0]?.id ?? '')
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState<Record<string, unknown>>({})
  const [cost, setCost] = useState<string | null>(null)
  const [task, setTask] = useState<Task>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submitting = useRef(false)
  const selected = models.find((model) => model.id === modelId)
  const fields = FIELDS.filter((name) => selected?.inputs[name])
  const parameters = Object.fromEntries(fields.flatMap((name) => {
    const value = values[name] ?? (selected?.inputs[name]?.type === 'boolean' ? selected.inputs[name].default : undefined)
    return value === undefined || value === '' ? [] : [[name, value]]
  }))
  const ready = Boolean(selected) && selected!.required.every((name) => parameters[name])
  const active = !!task && !terminal.has(task.status)
  const payload = JSON.stringify({ modelCode: modelId, parameters })

  useEffect(() => {
    setCost(null)
    if (!ready) return
    let cancelled = false
    const timer = setTimeout(() => {
      post<{ cost?: string | null }>('/estimate', JSON.parse(payload))
        .then((data) => { if (!cancelled) setCost(data.cost ?? null) })
        .catch(() => {})
    }, 400)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [payload, ready])

  useEffect(() => {
    if (!task?.taskId || !active) return
    const timer = setTimeout(() => {
      post<Task>('/status', { taskId: task.taskId }).then(setTask).catch(() => setTask({ ...task }))
    }, 3000)
    return () => clearTimeout(timer)
  }, [task, active])

  async function generate() {
    if (!ready || submitting.current || active) return
    submitting.current = true
    setBusy(true)
    setError('')
    try {
      setTask(await post<Task>('/generate', JSON.parse(payload)))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Music generation failed')
    } finally {
      setBusy(false)
      submitting.current = false
    }
  }

  const url = task?.status === 'SUCCEEDED' ? task.ossUrl || task.originUrl : undefined
  return (
    // OpenHiggsBolt's tokens for the antd controls, scoped to this panel.
    <ConfigProvider theme={{ algorithm: brandAlgorithm(theme.darkAlgorithm), token: { colorPrimary: brand.primary, colorTextLightSolid: brand.on, colorBgContainer: brand.panel, colorBorder: 'rgba(255,255,255,0.08)' } }}>
    <div className="muapi-music flex max-h-[70vh] flex-col gap-2 overflow-y-auto rounded-xl border border-white/[0.08] bg-[#0c0c0f] p-3.5 text-white">
      <span className="text-xs font-bold uppercase tracking-wider text-secondary">Generate music with your MuAPI key</span>
      {open ? (
        <MuapiModelPicker kind="image" className="w-full shrink-0" value={modelId} onSelect={setModelId} onClose={() => setOpen(false)}
          options={models.map((model) => ({ code: model.id, name: model.name }))} />
      ) : (
        <Button block onClick={() => setOpen(true)} aria-label="Music model">{selected?.name ?? 'Select Model'}</Button>
      )}
      {fields.map((name) => {
        const input = selected!.inputs[name]
        const label = input.title || name
        return input.type === 'boolean' ? (
          <Checkbox key={name} checked={Boolean(values[name] ?? input.default)}
            onChange={(event) => setValues({ ...values, [name]: event.target.checked })}>
            <span className="text-white">{label}</span>
          </Checkbox>
        ) : (
          <Input.TextArea key={name} aria-label={label} placeholder={`${label}${selected!.required.includes(name) ? ' (required)' : ''}`}
            autoSize={{ minRows: 1, maxRows: 4 }} value={String(values[name] ?? '')}
            onChange={(event) => setValues({ ...values, [name]: event.target.value })} />
        )
      })}
      <div className="flex items-center justify-between text-xs font-semibold px-1 py-1 min-h-[20px]">
        <span className="text-white/60">Estimated cost</span>
        {formatCost(cost) ? <span className="text-[var(--brand-primary)] font-mono">{formatCost(cost)}</span> : <span className="text-white/30">—</span>}
      </div>
      <Button type="primary" className="enabled:!border-primary enabled:!bg-primary enabled:!text-black" loading={busy || active} disabled={!ready || busy || active} onClick={() => void generate()}>
        {active ? 'Generating…' : 'Generate'}
      </Button>
      {error && <span className="text-xs text-red-400">{error}</span>}
      {task && terminal.has(task.status) && task.status !== 'SUCCEEDED' && (
        <span className="text-xs text-red-400">{task.userMessage || task.errorMessage || 'Music generation failed'}</span>
      )}
      {url && (
        <>
          <audio controls src={url} className="w-full" />
          <Button onClick={() => onUse({ name: String(parameters.title || selected!.name), url })}>Use this track</Button>
        </>
      )}
    </div>
    </ConfigProvider>
  )
}
