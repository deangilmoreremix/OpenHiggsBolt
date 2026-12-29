'use client'

import { useState, type ReactNode } from 'react'
import { StudioIconGlyph } from '@/components/studio/theme/StudioIconGlyph'
import type { AssistantModule, AssistantMode } from '@/types/assistant-api'
import { StudioCanvasDropdownPopover } from '@/components/studio/canvas/StudioCanvasDropdownMenu'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'
import { StudioComposerChip } from '@/components/studio/composer/StudioComposerChip'
import { getStudioComposerPopupContainer } from '@/utils/studio/studioComposerPopupContainer'
import { StudioCanvasSkillPicker } from './StudioCanvasSkillPicker'
import type { useCanvasSkillCatalog } from '@/hooks/studio/useCanvasSkillCatalog'
import '../composer/studio-composer.css'

export function StudioCanvasAssistantComposerTools({ moduleCode, mode, onModuleChange, executionPreference, onExecutionChange, selectedSkillCode, onSkillChange, skillCatalog, defaultModelCode, disabled = false, skillLocked = false, skillPickerOpen, onSkillPickerOpenChange, modelControl, modePending = false, modeError = '', onModeRetry }: {
  modelControl?: ReactNode
  modePending?: boolean; modeError?: string; onModeRetry?: () => void
  moduleCode: AssistantModule; mode: AssistantMode
  onModuleChange: (moduleCode: Extract<AssistantModule, 'UNIVERSAL' | 'SCREENWRITER'>, mode: AssistantMode) => void
  executionPreference: 'MANUAL' | 'AUTO'; onExecutionChange: (value: 'MANUAL' | 'AUTO') => void
  selectedSkillCode: string; onSkillChange: (code: string) => void; skillCatalog: ReturnType<typeof useCanvasSkillCatalog>
  defaultModelCode: string
  disabled?: boolean
  skillLocked?: boolean
  skillPickerOpen?: boolean
  onSkillPickerOpenChange?: (open: boolean) => void
}) {
  const [moduleOpen, setModuleOpen] = useState(false)
  const [executionOpen, setExecutionOpen] = useState(false)
  const moduleKey = moduleCode === 'UNIVERSAL' ? 'UNIVERSAL' : mode
  const moduleLabel = moduleCode === 'UNIVERSAL' ? 'All-round assistant' : mode === 'CRAFT' ? 'Original writing' : 'Edit / adapt'
  const auto = executionPreference === 'AUTO'
  return <div className="canvas-agent-composer__tools">
    <StudioCanvasDropdownPopover items={[
      { key: 'UNIVERSAL', label: 'All-round assistant', icon: <StudioIconGlyph name="assistantUniversal" /> },
      { key: 'CRAFT', label: 'Original writing', icon: <StudioIconGlyph name="assistantCraft" /> },
      { key: 'ADAPT', label: 'Edit / adapt', icon: <StudioIconGlyph name="assistantAdapt" /> }
    ]} activeKey={moduleKey} onSelect={(key) => { if (!disabled) onModuleChange(key === 'UNIVERSAL' ? 'UNIVERSAL' : 'SCREENWRITER', key === 'ADAPT' ? 'ADAPT' : 'CRAFT') }}
      open={moduleOpen} onOpenChange={setModuleOpen} placement="topLeft" ariaLabel="Choose assistant" getPopupContainer={getStudioComposerPopupContainer}
      trigger={<StudioCanvasTooltip open={moduleOpen ? false : undefined} title={disabled ? 'Processing, please wait' : moduleLabel}><StudioComposerChip disabled={disabled} label={moduleLabel} icon={<StudioIconGlyph name={moduleKey === 'UNIVERSAL' ? 'assistantUniversal' : moduleKey === 'CRAFT' ? 'assistantCraft' : 'assistantAdapt'} />} className="canvas-agent-tool-select" active={moduleOpen} aria-label={'Choose assistant, current: ' + moduleLabel} aria-haspopup="menu" aria-expanded={moduleOpen} /></StudioCanvasTooltip>} />
    {modelControl}
    {moduleCode === 'UNIVERSAL' ? <StudioCanvasSkillPicker executionReady open={skillPickerOpen} onOpenChange={onSkillPickerOpenChange} disabled={disabled || skillLocked} selectedCode={selectedSkillCode} defaultModelCode={defaultModelCode} catalog={skillCatalog} onSelect={onSkillChange} /> : null}
    <StudioCanvasDropdownPopover items={[
      { key: 'MANUAL', label: 'Manual generate', description: 'Confirm before paid generation; creative questions asked as usual', icon: <StudioIconGlyph name="manual" /> },
      { key: 'AUTO', label: 'Auto generate', description: 'Plan, fix and generate continuously; stop anytime', icon: <StudioIconGlyph name="auto" /> }
    ]} activeKey={executionPreference} onSelect={(value) => { if (!disabled) onExecutionChange(value as 'MANUAL' | 'AUTO') }}
      open={executionOpen && !modePending && !modeError} onOpenChange={value => { if (modeError) { onModeRetry?.(); return } if (!modePending) setExecutionOpen(value) }} placement="topLeft" ariaLabel="Choose generation mode" getPopupContainer={getStudioComposerPopupContainer}
      trigger={<StudioCanvasTooltip open={executionOpen ? false : undefined} title={modePending ? 'Verifying generation mode' : modeError || (auto ? 'Auto generate' : 'Manual generate')}><StudioComposerChip disabled={disabled || modePending} label={modePending ? 'Sync generation mode' : modeError ? 'Check generation mode' : auto ? 'Auto generate' : 'Manual generate'} icon={auto ? <StudioIconGlyph name="auto" /> : <StudioIconGlyph name="manual" />} arrow={false} className="canvas-agent-tool-select is-icon-only" active={executionOpen} aria-label={modePending ? 'Verifying generation mode' : modeError ? 'Reload generation mode' : 'Choose generation mode, current: ' + (auto ? 'Auto generate' : 'Manual generate')} aria-haspopup="menu" aria-expanded={executionOpen && !modePending && !modeError} /></StudioCanvasTooltip>} />
  </div>
}
