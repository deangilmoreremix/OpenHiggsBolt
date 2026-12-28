'use client'

import { Button, Input, Switch, message } from 'antd'
import { CopyOutlined, DeleteOutlined } from '@ant-design/icons'
import SettingSelectField from '../SettingSelectField'
import RichTextEditor from '~/components/common/RichTextEditor'
import { htmlPlainTextLength } from '~/utils/htmlPlain'
import type { SettingSelectOption } from '~/composables/usePromptDictionary'
import type { ParamSettingsDraftState, ParamSettingsMode } from './paramSettingsDraft'

interface DictOptions {
  cameraMovementOptions: SettingSelectOption[]
  shootingTechniqueOptions: SettingSelectOption[]
  compositionOptions: SettingSelectOption[]
  shotSizeOptions: SettingSelectOption[]
  cameraAngleOptions: SettingSelectOption[]
  focalLengthOptions: SettingSelectOption[]
  colorToneOptions: SettingSelectOption[]
  lightingOptions: SettingSelectOption[]
  techniqueOptions: SettingSelectOption[]
}

interface Props {
  mode: ParamSettingsMode
  draft: ParamSettingsDraftState
  dict: DictOptions
  onPatchDraft: (patch: Partial<ParamSettingsDraftState>) => void
}

function copyDraftText(text: string) {
  if (!text) return
  navigator.clipboard.writeText(text)
  message.success('Copied')
}

function copyDraftHtml(html: string) {
  if (!htmlPlainTextLength(html)) return
  navigator.clipboard.writeText(html)
  message.success('Copied')
}

/** 右侧参数选择区：分镜视频只读 / 多参生视频 / 生成分镜图 三种形态 */
export function ParamSettingsRightPanel({ mode, draft, dict, onPatchDraft }: Props) {
  const draftI2vPrimaryReference = (() => {
    const first = draft.i2vReferenceImages[0]
    if (!first?.url && !first?.thumbnail) return null
    return first
  })()

  /* 图生视频：右侧只读展示 */
  if (mode === 'storyboardVideo') {
    return (
      <>
        <div className="spsm-readonly-hint">The right panel supports multi-reference video only</div>
        <div className="spsm-readonly-block">
          <div className="spsm-field">
            <div className="spsm-switch-row">
              <div className="spsm-switch-label">
                <span className="spsm-dot" />
                3x3 multi-angle
              </div>
              <Switch checked={draft.nineGridEnabled} disabled={true} size="small" />
            </div>
          </div>
          <div className="spsm-field">
            <div className="spsm-field-title">Camera movement</div>
            <SettingSelectField
              modelValue={draft.selectedCameraMovement}
              options={dict.cameraMovementOptions}
              placeholder="Choose camera movement"
              panelTitle="Choose camera movement"
              open={false}
            />
            <div className="spsm-textarea-wrap">
              <Input
                value={draft.cameraMovementDesc}
                placeholder="Describe the camera movement"
                className="spsm-input-actions"
                disabled
                readOnly
              />
            </div>
          </div>
          <div className="spsm-field">
            <div className="spsm-field-title">Special technique</div>
            <SettingSelectField
              modelValue={draft.selectedShootingTechnique}
              options={dict.shootingTechniqueOptions}
              placeholder="Choose a special technique"
              panelTitle="Choose special technique"
              open={false}
            />
          </div>
        </div>
      </>
    )
  }

  /* 多参生视频：右侧仅展示镜头/拍摄参数（无分区标题） */
  if (mode === 'imageToVideo') {
    return (
      <>
        <div className="spsm-field">
          <div className="spsm-switch-row">
            <div className="spsm-switch-label">
              <span className="spsm-dot" />
              3x3 multi-angle
            </div>
            <Switch
              checked={draft.i2vNineGridEnabled}
              onChange={(v) => onPatchDraft({ i2vNineGridEnabled: v })}
              disabled={!draftI2vPrimaryReference}
              size="small"
            />
          </div>
        </div>
        <div className="spsm-field">
          <div className="spsm-field-title">Camera movement</div>
          <SettingSelectField
            modelValue={draft.i2vSelectedCameraMovement}
            onModelValueChange={(v) => onPatchDraft({ i2vSelectedCameraMovement: v })}
            options={dict.cameraMovementOptions}
            placeholder="Choose camera movement"
            panelTitle="Choose camera movement"
            open={draft.i2vActiveVideoSettingKey === 'cameraMovement'}
            onOpenChange={(v) =>
              onPatchDraft({ i2vActiveVideoSettingKey: v ? 'cameraMovement' : null })
            }
          />
          <div className="spsm-textarea-wrap">
            <Input
              value={draft.i2vCameraMovementDesc}
              onChange={(e) => onPatchDraft({ i2vCameraMovementDesc: e.target.value })}
              placeholder="Describe the camera movement"
              className="spsm-input-actions"
              suffix={
                <>
                  <DeleteOutlined
                    className="spsm-input-action"
                    onClick={(e) => {
                      e.stopPropagation()
                      onPatchDraft({ i2vCameraMovementDesc: '' })
                    }}
                  />
                  <CopyOutlined
                    className="spsm-input-action"
                    onClick={(e) => {
                      e.stopPropagation()
                      copyDraftText(draft.i2vCameraMovementDesc)
                    }}
                  />
                </>
              }
            />
          </div>
        </div>
        <div className="spsm-field">
          <div className="spsm-field-title">Special technique</div>
          <SettingSelectField
            modelValue={draft.i2vSelectedShootingTechnique}
            onModelValueChange={(v) => onPatchDraft({ i2vSelectedShootingTechnique: v })}
            options={dict.shootingTechniqueOptions}
            placeholder="Choose a special technique"
            panelTitle="Choose special technique"
            open={draft.i2vActiveVideoSettingKey === 'shootingTechnique'}
            onOpenChange={(v) =>
              onPatchDraft({ i2vActiveVideoSettingKey: v ? 'shootingTechnique' : null })
            }
          />
        </div>
      </>
    )
  }

  /* 生成分镜图 */
  return (
    <>
      <div className="spsm-field">
        <div className="spsm-field-title">Composition</div>
        <SettingSelectField
          modelValue={draft.selectedComposition}
          onModelValueChange={(v) => onPatchDraft({ selectedComposition: v })}
          options={dict.compositionOptions}
          placeholder="Choose composition"
          panelTitle="Choose composition"
          open={draft.activeSettingKey === 'composition'}
          onOpenChange={(v) => onPatchDraft({ activeSettingKey: v ? 'composition' : null })}
        />
        <div className="spsm-textarea-wrap spsm-textarea-wrap--rich">
          <RichTextEditor
            value={draft.compositionDesc}
            onChange={(v) => onPatchDraft({ compositionDesc: v })}
            minHeight="238px"
            placeholder="Describe the composition"
          />
          <div className="spsm-textarea-actions">
            <Button type="text" size="small" onClick={() => copyDraftHtml(draft.compositionDesc)}>
              <CopyOutlined />
            </Button>
            <Button type="text" size="small" onClick={() => onPatchDraft({ compositionDesc: '' })}>
              <DeleteOutlined />
            </Button>
          </div>
        </div>
      </div>
      <div className="spsm-field">
        <div className="spsm-field-title">Shot size</div>
        <SettingSelectField
          modelValue={draft.selectedShotSize}
          onModelValueChange={(v) => onPatchDraft({ selectedShotSize: v })}
          options={dict.shotSizeOptions}
          placeholder="Choose shot size"
          panelTitle="Choose shot size"
          open={draft.activeSettingKey === 'shotSize'}
          onOpenChange={(v) => onPatchDraft({ activeSettingKey: v ? 'shotSize' : null })}
        />
      </div>
      <div className="spsm-field">
        <div className="spsm-field-title">Shooting angle</div>
        <SettingSelectField
          modelValue={draft.selectedCameraAngle}
          onModelValueChange={(v) => onPatchDraft({ selectedCameraAngle: v })}
          options={dict.cameraAngleOptions}
          placeholder="Choose shooting angle"
          panelTitle="Choose shooting angle"
          open={draft.activeSettingKey === 'cameraAngle'}
          onOpenChange={(v) => onPatchDraft({ activeSettingKey: v ? 'cameraAngle' : null })}
        />
      </div>
      <div className="spsm-field">
        <div className="spsm-field-title">Focal length</div>
        <SettingSelectField
          modelValue={draft.selectedFocalLength}
          onModelValueChange={(v) => onPatchDraft({ selectedFocalLength: v })}
          options={dict.focalLengthOptions}
          placeholder="Choose focal length"
          panelTitle="Choose focal length"
          open={draft.activeSettingKey === 'focalLength'}
          onOpenChange={(v) => onPatchDraft({ activeSettingKey: v ? 'focalLength' : null })}
        />
      </div>
      <div className="spsm-field">
        <div className="spsm-field-title">Color tone</div>
        <SettingSelectField
          modelValue={draft.selectedColorTone}
          onModelValueChange={(v) => onPatchDraft({ selectedColorTone: v })}
          options={dict.colorToneOptions}
          placeholder="Choose color tone"
          panelTitle="Choose color tone"
          open={draft.activeSettingKey === 'colorTone'}
          onOpenChange={(v) => onPatchDraft({ activeSettingKey: v ? 'colorTone' : null })}
        />
      </div>
      <div className="spsm-field">
        <div className="spsm-field-title">Lighting</div>
        <SettingSelectField
          modelValue={draft.selectedLighting}
          onModelValueChange={(v) => onPatchDraft({ selectedLighting: v })}
          options={dict.lightingOptions}
          placeholder="Choose lighting"
          panelTitle="Choose lighting"
          open={draft.activeSettingKey === 'lighting'}
          onOpenChange={(v) => onPatchDraft({ activeSettingKey: v ? 'lighting' : null })}
        />
      </div>
      <div className="spsm-field">
        <div className="spsm-field-title">Cinematography technique</div>
        <SettingSelectField
          modelValue={draft.selectedTechnique}
          onModelValueChange={(v) => onPatchDraft({ selectedTechnique: v })}
          options={dict.techniqueOptions}
          placeholder="Choose technique"
          panelTitle="Choose technique"
          open={draft.activeSettingKey === 'technique'}
          onOpenChange={(v) => onPatchDraft({ activeSettingKey: v ? 'technique' : null })}
        />
      </div>
    </>
  )
}

export default ParamSettingsRightPanel
