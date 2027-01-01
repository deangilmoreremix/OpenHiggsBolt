'use client'

import { DownOutlined, RobotOutlined } from '@ant-design/icons'
import { Popover, Tooltip } from 'antd'
import { useEffect, useState } from 'react'
import type { UserSkillModelDefinition } from '~/types/user-skill'
import { MuapiModelPicker, muapiPickerKind } from '~/components/model-picker/MuapiModelPicker'

interface StoryScriptAgentModelPickerProps {
  models: UserSkillModelDefinition[]
  selectedModelCode: string
  disabled?: boolean
  onSelect: (modelCode: string) => void
}

export function StoryScriptAgentModelPicker({
  models,
  selectedModelCode,
  disabled = false,
  onSelect
}: StoryScriptAgentModelPickerProps) {
  const [open, setOpen] = useState(false)
  const availableModels = models.filter((model) => String(model.modelCode || '').trim())
  const selectedModel = availableModels.find((model) => model.modelCode === selectedModelCode)
  const selectedLabel = selectedModel?.modelName || selectedModel?.modelCode || selectedModelCode || 'Choose model'

  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [open])

  const pickerKind = muapiPickerKind(availableModels.map((model) => model.modelCode)) ?? 'image'

  const trigger = (
    <button
      type="button"
      className={`story-agent-model-picker__trigger${open ? ' is-open' : ''}`}
      aria-label={`Model: ${selectedLabel}`}
      aria-haspopup="listbox"
      aria-expanded={open}
      disabled={disabled || availableModels.length === 0}
    >
      <RobotOutlined aria-hidden />
      <span>{selectedLabel}</span>
      <DownOutlined className="story-agent-model-picker__arrow" aria-hidden />
    </button>
  )

  return (
    <Popover
      trigger="click"
      placement="topLeft"
      arrow={false}
      open={disabled ? false : open}
      onOpenChange={(next) => {
        if (!disabled) setOpen(next)
      }}
      destroyOnHidden
      getPopupContainer={() => document.body}
      classNames={{ root: 'story-agent-model-picker__popover' }}
      styles={{
        container: { padding: 0, background: 'transparent' },
        content: { padding: 0 }
      }}
      content={
        <MuapiModelPicker kind={pickerKind} value={selectedModelCode} onSelect={onSelect} onClose={() => setOpen(false)}
          options={availableModels.map((model) => ({ code: model.modelCode, name: model.modelName || model.modelCode, providerName: model.providerName || undefined }))} />
      }
    >
      <Tooltip title={open ? undefined : `Model: ${selectedLabel}`} placement="top">
        {trigger}
      </Tooltip>
    </Popover>
  )
}

export default StoryScriptAgentModelPicker
