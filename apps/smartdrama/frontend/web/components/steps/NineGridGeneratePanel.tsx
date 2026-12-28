'use client'

import { Input } from 'antd'
import type { ModelOption } from '~/types/modelAgentOptions'
import { assetUrl } from '~/utils/assetUrl'
import { emptyImageIconUrl as emptyImageIconRaw } from '~/utils/emptyImageIcon'
import type { SelectOption } from '~/utils/modelCapability'
import {
createDefaultNineGridAngles,
DEFAULT_NINE_GRID_ANGLE_PROMPTS,
NINE_GRID_CELL_LABELS
} from '~/utils/nineGridCameraAngles'
import GenerateModelConfigBlock from './GenerateModelConfigBlock'
import ModelSelectDropdown from './ModelSelectDropdown'
import './NineGridGeneratePanel.css'
const { TextArea } = Input

const emptyImageIconUrl = assetUrl(emptyImageIconRaw)

export interface NineGridGeneratePanelProps {
  referenceImageUrl: string
  angles: string[]
  modelValue: ModelOption
  modelOptions: ModelOption[]
  modelExpanded: boolean
  aspectRatio: string
  aspectRatioOptions?: SelectOption<string>[]
  onAnglesChange: (value: string[]) => void
  onModelExpandedChange: (value: boolean) => void
  onSelectModel: (model: ModelOption) => void
  onAspectRatioChange: (value: string) => void
}

const cellLabels = NINE_GRID_CELL_LABELS
const defaultAngles = [...DEFAULT_NINE_GRID_ANGLE_PROMPTS]

export function NineGridGeneratePanel({
  referenceImageUrl,
  angles,
  modelValue,
  modelOptions,
  modelExpanded,
  aspectRatio,
  aspectRatioOptions,
  onAnglesChange,
  onModelExpandedChange,
  onSelectModel,
  onAspectRatioChange
}: NineGridGeneratePanelProps) {
  function onAngleInput(index: number, value: string) {
    const next = [...angles]
    while (next.length < 9) next.push('')
    next[index] = value
    onAnglesChange(next)
  }

  function resetAngles() {
    onAnglesChange(createDefaultNineGridAngles())
  }

  return (
    <div className="nine-grid-generate-panel">
      <div className="nine-grid-section">
        <div className="nine-grid-section__label">
          <span className="nine-grid-dot" />
          Reference images
        </div>
        <p className="nine-grid-hint">Use the selected canvas image as the grid base</p>
        <div className="nine-grid-reference">
          {referenceImageUrl ? (
            <img
              src={referenceImageUrl}
              alt="Reference images"
              className="nine-grid-reference__img"
            />
          ) : (
            <div className="nine-grid-reference__empty">
              <img src={emptyImageIconUrl} alt="" className="empty-image-icon empty-image-icon--md" />
              <span>Choose a shot image on the left first</span>
            </div>
          )}
        </div>
      </div>

      <div className="nine-grid-section">
        <div className="nine-grid-section__head">
          <div className="nine-grid-section__label">
            <span className="nine-grid-dot" />
            Nine camera prompts
          </div>
          <button type="button" className="nine-grid-reset-btn" onClick={resetAngles}>
            Restore default
          </button>
        </div>
        <p className="nine-grid-hint">Each cell is one camera of the 3×3 grid, 9 in total; none may be empty</p>
        <div className="nine-grid-cells">
          {cellLabels.map((label, idx) => (
            <div key={idx} className="nine-grid-cell">
              <label className="nine-grid-cell__label">{label}</label>
              <TextArea
                value={angles[idx]}
                rows={2}
                maxLength={200}
                className="nine-grid-cell__input"
                placeholder={defaultAngles[idx]}
                onChange={(e) => onAngleInput(idx, e.target.value)}
              />
            </div>
          ))}
        </div>
      </div>

      <GenerateModelConfigBlock
        aspectRatio={aspectRatio}
        count={1}
        quality={'2k'}
        aspectRatioOptions={aspectRatioOptions}
        countOptions={[]}
        qualityOptions={[]}
        selectClass="setting-select"
        density="storyboard"
        showQuality3k={false}
        showAction={false}
        showTitle={true}
        title="Model settings"
        onAspectRatioChange={(v) => onAspectRatioChange(v)}
        modelSlot={
          <ModelSelectDropdown
            value={modelValue}
            options={modelOptions}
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

export default NineGridGeneratePanel
