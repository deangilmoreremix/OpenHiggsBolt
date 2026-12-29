'use client'

import { useMemo } from 'react'
import { Tag } from 'antd'
import { SettingOutlined } from '@ant-design/icons'
import type { StudioCanvasNode } from '@/types/studio'
import { useCreationStore } from '@/stores/creation'
import { useCreateFlowGlobalSettingModal } from '@/hooks/useCreateFlowGlobalSettingModal'
import { StudioComposerFrame } from '@/components/studio/composer/StudioComposerFrame'
import { StudioComposerChip } from '@/components/studio/composer/StudioComposerChip'
import { requestStudioFlowAdvancedModal } from '@/utils/studio/studioFlowAdvancedModal'
import {
  StudioFlowComposerHeader
} from './StudioFlowComposerShared'

export function StudioFlowGlobalSettingComposer({ node }: { node: StudioCanvasNode }) {
  const globalSetting = useCreationStore((state) => state.formData.globalSetting)
  const workTitle = useCreationStore((state) => state.workTitle)
  const { handleGlobalSettingConfirm } = useCreateFlowGlobalSettingModal()
  const parameters = useMemo(() => [
    globalSetting.aspectRatio ? `Ratio ${globalSetting.aspectRatio}` : '',
    globalSetting.creationMode ? `Mode ${globalSetting.creationMode}` : '',
    globalSetting.modelStrategy ? `Strategy ${globalSetting.modelStrategy}` : '',
    globalSetting.scriptType ? `Script ${globalSetting.scriptType}` : ''
  ].filter(Boolean), [globalSetting])

  return (
    <div className="studio-flow-composer nodrag nowheel">
      <StudioFlowComposerHeader node={node} subtitle={`${workTitle || 'Untitled work'} · project settings`} />
      <div className="studio-flow-composer__parameters">
        {parameters.map((item) => <Tag key={item}>{item}</Tag>)}
      </div>
      <StudioComposerFrame
        node={node}
        readOnly
        showSend={false}
        placeholder="Save project parameters below; use generation or full settings for the full form."
        bottomLeft={(
          <>
            <StudioComposerChip
              icon={<SettingOutlined />}
              label="Generation settings"
              arrow={false}
              onClick={() => requestStudioFlowAdvancedModal({ kind: 'project-gen-config' })}
            />
            <StudioComposerChip
              icon={<SettingOutlined />}
              label="Full settings"
              arrow={false}
              onClick={() => requestStudioFlowAdvancedModal({ kind: 'global-setting' })}
            />
          </>
        )}
      />
      <button
        type="button"
        className="studio-flow-composer__primary-action"
        onClick={() => void handleGlobalSettingConfirm({ navigateAfterSave: false })}
      >
        Save project parameters
      </button>
    </div>
  )
}
