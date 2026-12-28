'use client'

import { useEffect } from 'react'
import RichTextEditor from '~/components/common/RichTextEditor'
import type { ModelOption } from '~/types/modelAgentOptions'
import type { SelectOption } from '~/utils/modelCapability'
import './DialogueDrawPanel.css'
import GenerateModelConfigBlock from './GenerateModelConfigBlock'
import GenerateSourceImagesStrip from './GenerateSourceImagesStrip'
import ModelSelectDropdown from './ModelSelectDropdown'
import { EDIT_ASSET_PROMPT_MAX_CHARS } from '~/utils/htmlPlain'

type DialogueSourceType = 'storyboard' | 'asset'
type DialogueSourceImage = { url: string; title?: string }

export interface DialogueDrawPanelProps {
  sourceType: DialogueSourceType
  sourceImages: DialogueSourceImage[]
  instructionHtml: string
  modelValue: ModelOption
  modelOptions: ModelOption[]
  modelExpanded: boolean
  aspectRatio: string
  count: number
  quality: string
  aspectRatioOptions?: SelectOption<string>[]
  countOptions?: SelectOption<number>[]
  qualityOptions?: SelectOption<string>[]
  promptMaxLength?: number
  /** 参考图上限；分镜对话作图接口仅允许 1 张 */
  maxSourceCount?: number
  onRemoveSourceImage: (index: number) => void
  onOpenSourcePicker: () => void
  onInstructionHtmlChange: (value: string) => void
  onModelExpandedChange: (value: boolean) => void
  onSelectModel: (model: ModelOption) => void
  onAspectRatioChange: (value: string) => void
  onCountChange: (value: number) => void
  onQualityChange: (value: string) => void
}

export function DialogueDrawPanel({
  sourceType,
  sourceImages,
  instructionHtml,
  modelValue,
  modelOptions,
  modelExpanded,
  aspectRatio,
  count,
  quality,
  aspectRatioOptions,
  countOptions,
  qualityOptions,
  promptMaxLength = EDIT_ASSET_PROMPT_MAX_CHARS,
  maxSourceCount = 4,
  onRemoveSourceImage,
  onOpenSourcePicker,
  onInstructionHtmlChange,
  onModelExpandedChange,
  onSelectModel,
  onAspectRatioChange,
  onCountChange,
  onQualityChange
}: DialogueDrawPanelProps) {
  // Without a picture only text-to-image models can run, and with one only models that read it.
  const wanted = sourceImages.length ? ['image_to_image', 'image_edit'] : ['text_to_image']
  const usable = modelOptions.filter((option) =>
    !option.capabilityCodes?.length || option.capabilityCodes.some((code) => wanted.includes(code)))
  const replacement = usable.some((option) => option.id === modelValue.id) ? undefined
    : usable.find((option) => option.id === modelValue.id.replace(/-edit$/, '')) ?? usable[0]
  useEffect(() => {
    if (replacement && modelValue.id) onSelectModel(replacement)
  }, [replacement?.id, modelValue.id])

  return (
    <div className="dialogue-draw-panel create-modal-tab-panel" data-source-type={sourceType}>
      <div className="create-modal-tab-chrome dialogue-draw-panel__chrome">
        <GenerateSourceImagesStrip
          images={sourceImages}
          showAdder={sourceImages.length < maxSourceCount}
          showAdderText={!sourceImages.length}
          adderText="Import reference"
          emptyHint={maxSourceCount === 1 && !sourceImages.length ? 'Only 1 reference image is supported' : ''}
          onRemove={(index) => onRemoveSourceImage(index)}
          onOpenAdder={() => onOpenSourcePicker()}
        />
      </div>

      <div className="create-modal-prompt-shell">
        <RichTextEditor
          value={instructionHtml}
          className="dialogue-instruction"
          placeholder="Enter changes, e.g. sunset mood, happier expression, add atmospheric lighting"
          maxLength={promptMaxLength}
          showCount
          onChange={(value: string) => onInstructionHtmlChange(value)}
        />
      </div>

      <GenerateModelConfigBlock
        aspectRatio={aspectRatio}
        count={count}
        quality={quality}
        aspectRatioOptions={aspectRatioOptions}
        countOptions={countOptions}
        qualityOptions={qualityOptions}
        selectClass="setting-select"
        density="scene"
        showQuality3k={true}
        showAction={false}
        onAspectRatioChange={(v) => onAspectRatioChange(v)}
        onCountChange={(v) => onCountChange(v)}
        onQualityChange={(v) => onQualityChange(v)}
        modelSlot={
          <ModelSelectDropdown
            value={modelValue}
            options={usable}
            expanded={modelExpanded}
            onToggle={() => onModelExpandedChange(!modelExpanded)}
            onClose={() => onModelExpandedChange(false)}
            onSelect={(model: ModelOption) => onSelectModel(model)}
          />
        }
      />
    </div>
  )
}

export default DialogueDrawPanel
