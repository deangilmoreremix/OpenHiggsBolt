'use client'

import { ScissorOutlined } from '@ant-design/icons'
import { useStudioUiStore } from '@/stores/studioUi'
import { dispatchSmartEdit, openSmartEditEditor, useStudioSmartEdit } from '@/stores/studioSmartEdit'
import { StudioSmartEditPreview, StudioSmartEditSourcePreview } from './StudioSmartEditPreview'
import { useCanvasProjectRuntime } from '../free/CanvasProjectRuntimeContext'
import { StudioComposerChip } from '../composer/StudioComposerChip'
import type { StudioNodeData } from '@/types/studio'
import { defaultStudioSmartEditState, SMART_EDIT_PLAYBOOKS, smartEditSources } from '@/utils/studio/studioSmartEdit'
import './studio-smart-edit-editor.css'

export function StudioSmartEditNode({ nodeId, data }: { nodeId: string; data: StudioNodeData }) {
  const runtime = useCanvasProjectRuntime()
  const current = useStudioUiStore((state) => state.nodes.find((node) => node.id === nodeId)?.data) ?? data
  const source = useStudioUiStore((state) => smartEditSources(nodeId, state.nodes, state.edges).find((item) => item.data.kind === 'video'))
  const hasSources = useStudioUiStore((state) => smartEditSources(nodeId, state.nodes, state.edges).length > 0)
  const scopeKey = useStudioUiStore((state) => state.scopeKey)
  const editorOpen = useStudioSmartEdit((state) => state.scopeKey === scopeKey && state.nodeId === nodeId)
  const chrome = useStudioSmartEdit((state) => state.chrome)
  const draft = useStudioSmartEdit((state) => state.scopeKey === scopeKey && state.nodeId === nodeId ? state.previewTimeline : null)
  const edit = current.smartEdit ?? defaultStudioSmartEditState()
  const previewEdit = draft && !edit.timelineInitialized ? { ...edit, timeline: draft } : edit
  const docked = editorOpen && chrome === 'docked'
  const exporting = useStudioSmartEdit((state) => state.exportProgress[`${scopeKey}:${nodeId}`] !== undefined)
  const owner = runtime?.nodeEditLockOwner(nodeId)
  const readOnly = exporting || Boolean(runtime && (!runtime.canEdit || !runtime.canMutate || owner))
  const hasTimeline = Object.values(previewEdit.timeline).some((items) => Array.isArray(items) && items.length > 0)
  return <section className={`studio-smart-edit-node nowheel${docked ? ' is-preview' : ''}`} aria-label={docked ? 'Edit video' : 'Film edit settings'}>
    {!docked ? <div className="studio-smart-edit-node__playbooks" role="tablist" aria-label="Editing mode">
      {SMART_EDIT_PLAYBOOKS.map((item, index) => <StudioComposerChip
        key={item.id} label={item.label} arrow={false} role="tab" aria-selected={edit.playbook === item.id}
        active={edit.playbook === item.id} tabIndex={edit.playbook === item.id ? 0 : -1}
        className="nodrag" disabled={readOnly || current.status === 'generating'}
        onClick={() => dispatchSmartEdit(nodeId, { type: 'setPlaybook', playbook: item.id })}
        onKeyDown={(event) => {
          const next = event.key === 'ArrowRight' ? (index + 1) % 3 : event.key === 'ArrowLeft' ? (index + 2) % 3 : event.key === 'Home' ? 0 : event.key === 'End' ? 2 : -1
          if (next < 0) return
          event.preventDefault(); event.stopPropagation()
          dispatchSmartEdit(nodeId, { type: 'setPlaybook', playbook: SMART_EDIT_PLAYBOOKS[next].id })
          ;(event.currentTarget.parentElement?.children[next] as HTMLElement)?.focus()
        }} />)}
    </div> : null}
    {hasSources || hasTimeline || current.mediaUrl ? <div className="studio-smart-edit-node__preview nodrag">
      {editorOpen && chrome === 'expanded' ? <span className="studio-smart-edit-node__hint">Editing full screen</span> : hasTimeline ? <StudioSmartEditPreview nodeId={nodeId} edit={previewEdit} aspectRatio={current.generationOptions?.aspectRatio} active={docked} />
        : source?.data.mediaUrl || current.mediaUrl ? <StudioSmartEditSourcePreview url={source?.data.mediaUrl || current.mediaUrl!} />
          : <span className="studio-smart-edit-node__hint">Open the editor to arrange connected assets</span>}
      {!editorOpen ? <button type="button" data-smart-edit-open={nodeId} className="studio-smart-edit-node__open-label" aria-label="Open film editor" onClick={() => openSmartEditEditor(nodeId)}><ScissorOutlined /> Open film editor</button> : null}
    </div> : <div className="studio-smart-edit-node__empty"><ScissorOutlined /><p>Nothing here; connect video, image or audio nodes first</p></div>}
    {!docked && current.errorMessage ? <small role="alert">{current.errorMessage}</small> : null}
    {!docked && owner ? <small>{owner} Editing</small> : null}
  </section>
}
