'use client'

import { Button } from 'antd'
import { EditOutlined, EyeOutlined, SettingOutlined, SkinOutlined } from '@ant-design/icons'
import type { GlobalSettingData } from '@/types'
import { useStudioUiStore } from '@/stores/studioUi'
import { hasImmediateProjectConfigAssetLock } from '@/utils/projectConfigAssetGuard'
import { useStudioFlowRuntime } from '../StudioFlowRuntimeProvider'

const CREATION_MODE_LABEL: Record<string, string> = {
  i2v: 'Image to video',
  multi: 'Multi-ref',
  pro: 'Pro',
  auto_grid: 'Auto grid'
}

export function StudioFlowSetupSummary({ draft }: { draft: GlobalSettingData }) {
  const runtime = useStudioFlowRuntime()
  const nodes = useStudioUiStore((state) => state.nodes)
  const contentLocked = hasImmediateProjectConfigAssetLock({
    styleLocked: draft.styleLocked === true,
    nodes
  })
  return (
    <article className="studio-flow-setup-summary">
      <header>
        <SettingOutlined />
        <strong>Project settings</strong>
        <Button
          type="text"
          size="small"
          icon={contentLocked ? <EyeOutlined /> : <EditOutlined />}
          onClick={() => runtime?.openEditor('global-setting')}
        >
          {contentLocked ? 'View' : 'Modify'}
        </Button>
      </header>
      <div className="studio-flow-setup-summary__chips">
        <span className="studio-flow-setup-summary__chip">
          {draft.selectedStyle?.thumbnail ? (
            <i
              className="studio-flow-setup-style__preview"
              style={{ backgroundImage: `url("${String(draft.selectedStyle.thumbnail).replace(/"/g, '%22')}")` }}
            />
          ) : (
            <SkinOutlined />
          )}
          {draft.selectedStyle?.name || 'No style'}
        </span>
        <span className="studio-flow-setup-summary__chip">
          {CREATION_MODE_LABEL[draft.creationMode || ''] || draft.creationMode}
        </span>
        <span className="studio-flow-setup-summary__chip">{draft.aspectRatio}</span>
        <span className="studio-flow-setup-summary__chip">
          {draft.scriptType === 'monologue' ? 'Live-action narration' : 'Drama'}
        </span>
      </div>
      <p>Settings were saved at project creation. After you generate and bring in the script, assets, form images, storyboards, video and voice-over are created automatically; export the film from the "Delivery" menu.</p>
    </article>
  )
}
