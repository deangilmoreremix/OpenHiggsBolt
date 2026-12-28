'use client'

import { Button, Tag, message } from 'antd'
import { EditOutlined } from '@ant-design/icons'
import type { StudioCanvasNode } from '@/types/studio'
import { useCreationStore } from '@/stores/creation'
import { openStudioFlowBoundEntity } from '@/utils/studio/studioFlowEntityEditor'

const STEP_ACTION: Record<NonNullable<StudioCanvasNode['data']['flowBinding']>['step'], string> = {
  'global-setting': 'Edit project settings',
  'story-script': 'Open script editor',
  'scene-character': 'Open asset editor',
  'storyboard-script': 'Open storyboard editor',
  'storyboard-video': 'Open video editor',
  dubbing: 'Open voice-over editor',
  preview: 'Open final timeline'
}

/** 流程节点仅投影七步流程参数，不显示自由画布新增的 Composer 功能。 */
export function StudioFlowNodeComposer({ node }: { node: StudioCanvasNode }) {
  const globalSetting = useCreationStore((state) => state.formData.globalSetting)
  const storyboardPanels = useCreationStore((state) => state.formData.storyboardScript.panels)
  const projectId = useCreationStore((state) => state.currentProjectId)
  const binding = node.data.flowBinding
  if (!binding) return null
  const parameters = binding.step === 'global-setting' || binding.role === 'step' ? [
    globalSetting.creationMode ? `Creation mode: ${globalSetting.creationMode}` : '',
    globalSetting.aspectRatio ? `Ratio: ${globalSetting.aspectRatio}` : '',
    globalSetting.modelStrategy ? `Model strategy: ${globalSetting.modelStrategy}` : '',
    globalSetting.scriptType ? `Script type: ${globalSetting.scriptType}` : ''
  ].filter(Boolean) : []
  const openEditor = () => {
    if (!openStudioFlowBoundEntity(binding, storyboardPanels, projectId)) {
      message.warning('Server entity not found, refresh the workflow canvas and retry')
    }
  }
  return (
    <div className="studio-flow-composer nodrag nowheel">
      <div className="studio-flow-composer__heading">
        <span>{binding.role === 'step' ? 'Workflow control node' : 'Server workflow entity'}</span>
        <Tag color={node.data.status === 'failed' ? 'error' : node.data.status === 'success' ? 'success' : 'default'}>
          {node.data.status === 'generating' ? 'Generating' : node.data.status === 'queued' ? 'Queued' : node.data.status === 'success' ? 'Done' : node.data.status === 'failed' ? 'Failed' : 'Pending'}
        </Tag>
      </div>
      {parameters.length ? (
        <div className="studio-flow-composer__parameters">
          {parameters.map((parameter) => <span key={parameter}>{parameter}</span>)}
        </div>
      ) : null}
      <Button type="primary" icon={<EditOutlined />} onClick={openEditor}>
        {STEP_ACTION[binding.step]}
      </Button>
      <small>{binding.role === 'step'
        ? 'Global parameters are managed by the original workflow.'
        : 'Model, ratio, resolution and history are managed in the original editor.'}</small>
    </div>
  )
}
