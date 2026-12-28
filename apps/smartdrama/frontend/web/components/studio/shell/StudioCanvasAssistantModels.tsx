'use client'

import { useState } from 'react'
import { StudioIconGlyph } from '@/components/studio/theme/StudioIconGlyph'
import { StudioModelTypeTabs } from '@/components/studio/composer/StudioModelTypeTabs'
import { CloseOutlined, PictureOutlined, ToolOutlined, VideoCameraOutlined } from '@ant-design/icons'
import type { AssistantModelSelection } from '@/types/assistant-api'
import { useCanvasAssistantModels } from '@/hooks/studio/useCanvasAssistantModels'
import { StudioCanvasPopover } from '@/components/studio/canvas/StudioCanvasPopover'
import { STUDIO_CANVAS_DROPDOWN_POPOVER_CLASS } from '@/components/studio/canvas/StudioCanvasDropdownMenu'
import { StudioModelMenuOption } from '@/components/studio/composer/StudioModelMenuOption'
import { StudioModelMenuState } from '@/components/studio/composer/StudioModelMenuState'
import { StudioComposerChip } from '@/components/studio/composer/StudioComposerChip'
import { MuapiModelPicker, muapiPickerKind } from '@/components/model-picker/MuapiModelPicker'
import { getStudioComposerPopupContainer } from '@/utils/studio/studioComposerPopupContainer'

const MODEL_TYPES = [{ value: 'image', label: 'Image' }, { value: 'video', label: 'Video' }] as const

export function StudioCanvasAssistantModels({ selected, disabled, onChange }: {
  selected: AssistantModelSelection[]; disabled: boolean; onChange: (models: AssistantModelSelection[]) => void
}) {
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<'image' | 'video'>('image')
  const [search, setSearch] = useState('')
  const imageCatalog = useCanvasAssistantModels('image', true)
  const videoCatalog = useCanvasAssistantModels('video', true)
  const catalog = kind === 'image' ? imageCatalog : videoCatalog
  const query = search.trim().toLocaleLowerCase()
  const options = catalog.data.filter(item => [item.modelName, item.modelCode, item.providerName].some(value => value?.toLocaleLowerCase().includes(query)))
  const active = selected.find(model => model.modelType === kind)?.modelCode
  const pickerKind = muapiPickerKind(catalog.data.map(item => item.modelCode))
  const choose = (code: string) => {
    const item = catalog.data.find(model => model.modelCode === code)
    if (item) onChange([...selected.filter(model => model.modelType !== kind), { modelType: kind, modelCode: item.modelCode, modelName: item.modelName, providerName: item.providerName || undefined }])
  }
  return <StudioCanvasPopover open={open && !disabled} onOpenChange={value => { if (!disabled) setOpen(value) }}
    trigger="click" placement="topLeft" arrow={false} autoAdjustOverflow
    align={{ htmlRegion: 'visible', overflow: { adjustX: true, adjustY: true, shiftX: true, shiftY: true } }} classNames={{ root: STUDIO_CANVAS_DROPDOWN_POPOVER_CLASS }}
    getPopupContainer={getStudioComposerPopupContainer} content={pickerKind ? <div className="muapi-model-picker flex w-[min(480px,calc(100vw-2rem))] flex-col rounded-xl border border-white/[0.08] bg-[#0c0c0f] text-white shadow-[0_10px_40px_rgba(0,0,0,0.8)]" role="dialog" aria-label="Choose image or video models">
      <div className="flex gap-1.5 px-3.5 pt-3.5">{MODEL_TYPES.map(type => <button key={type.value} type="button" aria-pressed={kind === type.value} onClick={() => { setKind(type.value); setSearch('') }}
        className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-[10px] font-bold ${kind === type.value ? 'border-primary/30 bg-primary/15 text-primary' : 'border-white/[0.04] bg-white/[0.02] text-white/50 hover:text-white'}`}>{type.label}</button>)}</div>
      <MuapiModelPicker key={kind} className="w-full !border-0 !shadow-none" kind={pickerKind} value={active}
        options={catalog.data.map(item => ({ code: item.modelCode, name: item.modelName, providerName: item.providerName || undefined }))}
        onSelect={choose} onClose={() => setOpen(false)} />
    </div> : <div className="studio-model-menu studio-model-menu--tabbed" role="dialog" aria-label="Choose image or video models">
      <StudioModelTypeTabs options={MODEL_TYPES} value={kind} onChange={type => { setKind(type); setSearch('') }} />
      <div className="studio-model-menu__filters">
        <input aria-label="Search model or provider" placeholder="Search model or provider" value={search} onChange={event => setSearch(event.target.value)} />
        <button type="button" disabled={catalog.loading} onClick={catalog.reload}>Reload</button>
      </div>
      <StudioModelMenuState loading={catalog.loading} error={catalog.error} hasModels={Boolean(catalog.data.length)} hasMatches={Boolean(options.length)} />
      <div className="studio-model-menu__list studio-canvas-popover-scroll" role="listbox" aria-busy={catalog.loading} aria-label={kind === 'image' ? 'Image models' : 'Video models'}>
        {options.map(item => <StudioModelMenuOption key={item.modelCode} item={item} selected={active === item.modelCode} onSelect={() => {
          choose(item.modelCode)
          setOpen(false)
        }} />)}
      </div>
    </div>}>
    <StudioComposerChip label="Model" icon={<StudioIconGlyph name="model" />} className="canvas-agent-tool-select is-icon-only" arrow={false} disabled={disabled} active={open}
      aria-label="Choose image or video models" aria-haspopup="dialog" aria-expanded={open && !disabled} />
  </StudioCanvasPopover>
}

export function StudioCanvasAssistantChoices({ models, skill, disabled, onRemoveModel, onRemoveSkill }: {
  models: AssistantModelSelection[]; skill?: { code: string; name: string }; disabled: boolean
  onRemoveModel: (type: 'image' | 'video') => void; onRemoveSkill: () => void
}) {
  if (!models.length && !skill) return null
  return <ul className="canvas-assistant-choice-chips" aria-label="Chosen models and Skill">
    {models.map(model => <li key={model.modelType} title={[model.modelName, model.providerName].filter(Boolean).join(' · ')}>
      {model.modelType === 'image' ? <PictureOutlined aria-hidden /> : <VideoCameraOutlined aria-hidden />}<span>{model.modelName}</span>
      <button type="button" disabled={disabled} aria-label={`Remove ${model.modelType === 'image' ? 'image' : 'video'} model: ${model.modelName}`} onClick={() => onRemoveModel(model.modelType)}><CloseOutlined aria-hidden /></button>
    </li>)}
    {skill ? <li title={skill.name}><ToolOutlined aria-hidden /><span>{skill.name}</span><button type="button" disabled={disabled} aria-label={`Remove Skill: ${skill.name}`} onClick={onRemoveSkill}><CloseOutlined aria-hidden /></button></li> : null}
  </ul>
}
