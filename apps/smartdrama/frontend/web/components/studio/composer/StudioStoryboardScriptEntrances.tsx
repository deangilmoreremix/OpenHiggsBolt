'use client'

import { useCallback, useEffect, useState } from 'react'
import { FileTextOutlined, LinkOutlined } from '@ant-design/icons'
import { Button, Modal, Select, Tooltip, message } from 'antd'
import { useStudioUiStore } from '@/stores/studioUi'
import type { StudioCanvasNode } from '@/types/studio'
import { studioNodeToComposerRef } from '@/utils/studio/studioReferencePicker'
import { upsertComposerRef } from '@/utils/studio/studioComposerRefs'
import { storyboardRowsToPrompt, studioStoryboardProgress } from '@/utils/studio/studioStoryboardScript'
import { resolveStudioScriptNodeText } from '@/utils/studio/studioScriptNode'
import { StudioComposerChip } from './StudioComposerChip'
import {
  StudioStoryboardScriptWorkflowModal,
  type StudioStoryboardWorkflowDraft
} from './StudioStoryboardScriptWorkflowModal'

export function StudioStoryboardScriptEntrances({
  node,
  variant = 'chips'
}: {
  node: StudioCanvasNode
  /** chips：嵌在 Composer top 行，与放大按钮水平对齐；legacy 仅测试兼容 */
  variant?: 'chips' | 'legacy'
}) {
  const nodes = useStudioUiStore((state) => state.nodes)
  const updateNodeData = useStudioUiStore((state) => state.updateNodeData)
  const addConnection = useStudioUiStore((state) => state.addConnection)
  const [tableOpen, setTableOpen] = useState(false)
  const [sourceOpen, setSourceOpen] = useState(false)
  const [sourceId, setSourceId] = useState('')
  const content = resolveStudioScriptNodeText(node.data)
  const empty = !content
  const candidates = nodes.filter((item) => item.id !== node.id &&
    (item.data.kind === 'text' || item.data.kind === 'storyboard_script') &&
    resolveStudioScriptNodeText(item.data))
  const source = candidates.find((item) => item.id === sourceId)
  const realGenerateReason = 'The batch API reads only saved project scripts, not arbitrary node text; the per-node API is not available yet'

  useEffect(() => {
    const openEditor = (event: Event) => {
      const nodeId = String((event as CustomEvent<{ nodeId?: string }>).detail?.nodeId ?? '')
      if (nodeId === node.id) setTableOpen(true)
    }
    window.addEventListener('studio:open-storyboard-editor', openEditor)
    return () => window.removeEventListener('studio:open-storyboard-editor', openEditor)
  }, [node.id])

  const connectSource = () => {
    if (!source) return
    const sourceText = resolveStudioScriptNodeText(source.data)
    updateNodeData(node.id, {
      prompt: `Generate a storyboard script from the source script "${source.data.title}":\n${sourceText}`,
      composerRefs: upsertComposerRef(node.data.composerRefs, studioNodeToComposerRef(source)),
      sourceScriptNodeId: source.id
    })
    if (!useStudioUiStore.getState().edges.some((edge) => edge.source === source.id && edge.target === node.id)) {
      addConnection({ source: source.id, target: node.id, sourceHandle: null, targetHandle: null }, 'reference')
    }
    message.success('Script source connected and written to Composer')
  }

  /** Live edits stay selection-safe; only closing records one undo snapshot. */
  const saveDraft = useCallback((draft: StudioStoryboardWorkflowDraft, recordHistory = false) => {
    const prompt = storyboardRowsToPrompt(draft.rows)
    const complete = studioStoryboardProgress(draft.rows, draft.assets).complete
    updateNodeData(node.id, {
      storyboardRows: draft.rows,
      storyboardAssets: draft.assets,
      storyboardWorkflowStep: draft.step,
      storyboardPromptMode: draft.promptMode,
      prompt,
      resultSummary: prompt,
      mediaKind: 'text',
      status: complete ? 'success' : 'empty',
      errorMessage: undefined
    }, recordHistory)
  }, [node.id, updateNodeData])

  const actions = !empty ? (
    <div className={variant === 'chips' ? 'studio-script-entrance-chips' : 'studio-script-local-actions'}>
      {variant === 'chips' ? (
        <>
          <StudioComposerChip
            icon={<FileTextOutlined aria-hidden />}
            label="Full-screen table"
            arrow={false}
            onClick={() => setTableOpen(true)}
          />
          <StudioComposerChip
            icon={<LinkOutlined aria-hidden />}
            label="Connect script source"
            arrow={false}
            onClick={() => setSourceOpen(true)}
          />
        </>
      ) : (
        <>
          <Button icon={<FileTextOutlined />} onClick={() => setTableOpen(true)}>Full-screen table</Button>
          <Button icon={<LinkOutlined />} onClick={() => setSourceOpen(true)}>Connect script source</Button>
        </>
      )}
    </div>
  ) : null

  return (
    <>
      {actions}
      {tableOpen ? (
        <StudioStoryboardScriptWorkflowModal
          open
          node={node}
          onClose={() => setTableOpen(false)}
          onSave={saveDraft}
        />
      ) : null}
      <Modal open={sourceOpen} title="Generate storyboard script from script" footer={null} className="create-flow-modal studio-script-source-modal" onCancel={() => setSourceOpen(false)}>
        <div className="studio-script-source">
          <Select
            value={sourceId || undefined}
            placeholder="Choose an existing text or script node"
            options={candidates.map((item) => ({ value: item.id, label: item.data.title }))}
            onChange={setSourceId}
          />
          {!candidates.length ? <p>No script source on the canvas. Create a text node or upload a script.</p> : null}
          <p>{realGenerateReason}. You can still link a source node and write its text into Composer.</p>
          <div>
            <Button disabled={!source} onClick={connectSource}>Connect and write to Composer</Button>
            <Tooltip title={realGenerateReason}><span><Button type="primary" disabled>Start real script task</Button></span></Tooltip>
          </div>
        </div>
      </Modal>
    </>
  )
}
