'use client'

/* eslint-disable @next/next/no-img-element -- 画布素材支持运行时 URL、blob 与 data 预览。 */
import { useState } from 'react'
import { AudioOutlined, PlusOutlined } from '@ant-design/icons'
import { Button, Input, Modal, Spin, message } from 'antd'
import type { StudioCanvasNode, StudioStoryboardAssetKind, StudioStoryboardDialogueItem, StudioStoryboardTableRow } from '@/types/studio'

export function StudioStoryboardTextModal({ open, title, value, placeholder, onClose, onSave }: { open: boolean; title: string; value: string; placeholder: string; onClose: () => void; onSave: (value: string) => void }) {
  const [draft, setDraft] = useState(() => ({ source: value, value }))
  const input = draft.source === value ? draft.value : value
  return <Modal open={open} title={title} footer={null} width={620} destroyOnHidden className="create-flow-modal studio-storyboard-editor-modal" onCancel={onClose}><Input.TextArea autoFocus rows={7} value={input} placeholder={placeholder} onChange={(event) => setDraft({ source: value, value: event.target.value })} /><footer><span>Click save to write to the script node immediately</span><Button type="primary" onClick={() => onSave(input.trim())}>Save</Button></footer></Modal>
}

export function StudioStoryboardDialogueModal({ row, onClose, onSave }: { row?: StudioStoryboardTableRow; onClose: () => void; onSave: (items: StudioStoryboardDialogueItem[]) => void }) {
  const sourceKey = `${row?.id || ''}:${JSON.stringify(row?.dialogue ?? [])}`
  const [draft, setDraft] = useState(() => ({ sourceKey, items: row?.dialogue ?? [] }))
  const items = draft.sourceKey === sourceKey ? draft.items : row?.dialogue ?? []
  const patch = (id: string, change: Partial<StudioStoryboardDialogueItem>) => setDraft({ sourceKey, items: items.map((item) => item.id === id ? { ...item, ...change } : item) })
  const add = (kind: 'dialogue' | 'narration') => {
    if (items.length >= 50) { message.info('Up to 50 dialogue/narration lines per shot'); return }
    setDraft({ sourceKey, items: [...items, { id: `line-${Date.now()}-${items.length}`, kind, content: '' }] })
  }
  const limitReached = items.length >= 50
  return <Modal open={Boolean(row)} title={row ? `${row.shot} · dialogue and narration` : ''} footer={null} width={720} destroyOnHidden className="create-flow-modal studio-storyboard-editor-modal" onCancel={onClose}><div className="studio-storyboard-dialogue">{items.map((item) => <div key={item.id}><b className={item.kind === 'dialogue' ? 'is-dialogue' : 'is-narration'}>{item.kind === 'dialogue' ? 'Line' : 'Narration'}</b>{item.kind === 'dialogue' ? <Input value={item.speaker} placeholder="No character bound" onChange={(event) => patch(item.id, { speaker: event.target.value })} /> : null}<Input value={item.content} placeholder={item.kind === 'dialogue' ? 'Enter line' : 'Enter narration'} onChange={(event) => patch(item.id, { content: event.target.value })} /><button type="button" onClick={() => setDraft({ sourceKey, items: items.filter((line) => line.id !== item.id) })}>×</button></div>)}{!items.length ? <p>No dialogue or narration; add as many as needed.</p> : null}<footer><div><Button disabled={limitReached} title={limitReached ? 'Up to 50 per shot' : undefined} onClick={() => add('dialogue')}><PlusOutlined />Add line</Button><Button disabled={limitReached} title={limitReached ? 'Up to 50 per shot' : undefined} onClick={() => add('narration')}><PlusOutlined />Add narration</Button></div><Button type="primary" onClick={() => onSave(items)}>Save</Button></footer></div></Modal>
}

export function StudioStoryboardMovementModal({ row, options, onClose, onSave }: { row?: StudioStoryboardTableRow; options: Array<{ label: string; value: string; imageUrl?: string }>; onClose: () => void; onSave: (value: string) => void }) {
  const sourceKey = `${row?.id || ''}:${row?.cameraMovement || ''}`
  const [draft, setDraft] = useState(() => ({ sourceKey, value: row?.cameraMovement ?? '' }))
  const value = draft.sourceKey === sourceKey ? draft.value : row?.cameraMovement ?? ''
  return <Modal open={Boolean(row)} title={row ? `${row.shot} · choose camera move` : ''} footer={null} width={820} destroyOnHidden className="create-flow-modal studio-storyboard-editor-modal" onCancel={onClose}><div className="studio-storyboard-movement-grid">{options.map((option) => <button key={option.value} type="button" className={value === option.value ? 'is-active' : ''} onClick={() => setDraft({ sourceKey, value: option.value })}>{option.imageUrl ? <img src={option.imageUrl} alt="" /> : <i><AudioOutlined /></i>}<span>{option.label}</span></button>)}{!options.length ? <p>Camera move data not loaded, try later.</p> : null}</div><footer className="studio-storyboard-editor-modal__footer"><Button onClick={onClose}>Cancel</Button><Button type="primary" disabled={!value} onClick={() => onSave(value)}>Save</Button></footer></Modal>
}

export function StudioStoryboardPromptModal({ row, promptMode, smartDisabledReason, loading, streamPreview, onMode, onClose, onPatch, onSynthesize, onStop }: { row?: StudioStoryboardTableRow; promptMode: 'smart' | 'balanced'; smartDisabledReason: string | null; loading: boolean; streamPreview: string; onMode: (mode: 'smart' | 'balanced') => void; onClose: () => void; onPatch: (patch: Partial<StudioStoryboardTableRow>) => void; onSynthesize: () => void; onStop: () => void }) {
  const sourceKey = `${row?.id || ''}:${row?.finalPrompt || ''}:${row?.motionPrompt || ''}`
  const [draft, setDraft] = useState(() => ({ sourceKey, finalPrompt: row?.finalPrompt ?? '', motionPrompt: row?.motionPrompt ?? '' }))
  const value = draft.sourceKey === sourceKey
    ? draft
    : { sourceKey, finalPrompt: row?.finalPrompt ?? '', motionPrompt: row?.motionPrompt ?? '' }
  const smartDisabled = promptMode === 'smart' && Boolean(smartDisabledReason)
  const close = () => {
    if (loading) { message.info('Stop the current generation first'); return }
    onPatch({ finalPrompt: value.finalPrompt, motionPrompt: value.motionPrompt })
    onClose()
  }
  return <Modal open={Boolean(row)} title={row ? `${row.shot} · final prompt` : ''} footer={null} width={780} destroyOnHidden closable={!loading} keyboard={!loading} mask={{ closable: !loading }} className="create-flow-modal studio-storyboard-prompt-modal" onCancel={close}><div className="studio-storyboard-prompt-editor"><label><span>Storyboard prompt <small>Auto save</small></span><Input.TextArea disabled={loading} rows={7} value={value.finalPrompt} placeholder="Click to generate the prompt now; clicking again overwrites it." onChange={(event) => setDraft({ ...value, finalPrompt: event.target.value })} onBlur={() => onPatch({ finalPrompt: value.finalPrompt })} /></label><label><span>Video motion prompt <small>Auto save</small></span><Input.TextArea disabled={loading} rows={7} value={value.motionPrompt} placeholder="Describe action pacing, camera moves and timing." onChange={(event) => setDraft({ ...value, motionPrompt: event.target.value })} onBlur={() => onPatch({ motionPrompt: value.motionPrompt })} /></label>{smartDisabled ? <p className="studio-storyboard-synthesis__warning">{smartDisabledReason}</p> : null}{loading ? <StudioStoryboardStream content={streamPreview} /> : null}<footer><StudioStoryboardPromptMode value={promptMode} disabled={loading} onChange={onMode} />{loading ? <Button danger onClick={onStop}>Stop generating</Button> : <Button type="primary" title={smartDisabled ? smartDisabledReason || undefined : undefined} disabled={smartDisabled} onClick={onSynthesize}>{row?.finalPrompt ? 'Recompose prompt' : 'Compose prompt now'}</Button>}</footer></div></Modal>
}

export function StudioStoryboardAssetPickerModal({ openKind, nodes, onClose, onSelect }: { openKind: StudioStoryboardAssetKind | null; nodes: StudioCanvasNode[]; onClose: () => void; onSelect: (node: StudioCanvasNode) => void }) {
  const label = openKind === 'scene' ? 'Scenes' : openKind === 'character' ? 'Characters' : openKind === 'prop' ? 'Props' : ''
  return <Modal open={Boolean(openKind)} title={`Choose ${label} image`} footer={null} width={960} destroyOnHidden className="create-flow-modal studio-storyboard-asset-picker" onCancel={onClose}><div className="studio-storyboard-asset-picker__grid">{nodes.map((node) => <button key={node.id} type="button" onClick={() => onSelect(node)}><img src={node.data.mediaUrl} alt={node.data.title} /><span>{node.data.title}</span></button>)}{!nodes.length ? <div className="studio-storyboard-asset-picker__empty">No images on this canvas; upload or generate an image node first.</div> : null}</div></Modal>
}

export function StudioStoryboardPromptMode({ value, disabled = false, onChange }: { value: 'smart' | 'balanced'; disabled?: boolean; onChange: (value: 'smart' | 'balanced') => void }) {
  return <div className="studio-storyboard-prompt-mode"><button type="button" disabled={disabled} className={value === 'smart' ? 'is-active' : ''} title="Waiting for the backend canvas storyboard prompt API" onClick={() => onChange('smart')}><i />Smart compose · pending</button><button type="button" disabled={disabled} className={value === 'balanced' ? 'is-active' : ''} onClick={() => onChange('balanced')}><i />Even split · local rule</button></div>
}

export function StudioStoryboardStream({ content }: { content: string }) {
  return <div className="studio-storyboard-stream" aria-live="polite"><header><Spin size="small" /><strong>Model is streaming</strong></header><pre>{content || 'Model connected, waiting for the first chunk…'}</pre></div>
}
