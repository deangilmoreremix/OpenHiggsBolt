'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button, message, Modal } from 'antd'
import {
  CloseOutlined,
  CopyOutlined,
  EditOutlined,
  HighlightOutlined
} from '@ant-design/icons'
import { useCanvasProjectRuntime } from '@/components/studio/free/CanvasProjectRuntimeContext'
import { StudioCanvasScriptAgentPanel } from './StudioCanvasScriptAgentPanel'
import StoryScriptAgentPanel from '@/components/steps/story-script-agent/StoryScriptAgentPanel'
import { useStoryScriptAgent } from '@/hooks/useStoryScriptAgent'
import { useCreationStore } from '@/stores/creation'
import { useStudioStoryScriptAgent } from '@/components/studio/StudioStoryScriptAgentProvider'
import { useStudioPanelPresence } from '@/hooks/studio/useStudioPanelPresence'
import { useStudioScriptNodeSave } from '@/hooks/studio/useStudioScriptNodeSave'
import type { StudioFlowBinding } from '@/types/studio'
import type { EditorTextSelection } from '@/utils/quill/editorTextSelection'
import {
  htmlToPlainText,
  htmlPureTextCharCount,
  isHtmlContentEmpty,
  scriptApiTextToEditorHtml,
  STORY_SCRIPT_MAX_CHARS_MOVIE,
  STORY_SCRIPT_MAX_CHARS_SERIES
} from '@/utils/htmlPlain'
import {
  editorTextSelectionKey,
  normalizeStoryScriptAgentReferences,
  parseStoryScriptAgentReplacements,
  storyScriptAgentReferencesOverlap
} from '@/utils/storyScriptAgentReference'
import { formatEditorSelectionLocation } from '@/utils/quill/editorTextSelection'
import {
  applyPlainTextReplacements,
  readPlainTextSelectionFromElement
} from '@/utils/studio/plainTextSelection'
import { resolveStudioScriptScopeFromBinding } from '@/utils/studio/studioScriptNode'
import { copyStudioScriptText } from './StudioScriptNodePreview'
import '@/components/steps/story-script-agent/story-script-agent.css'

type WorkspaceMode = 'view' | 'edit'

export function StudioScriptNodeWorkspaceModal({
  open,
  nodeId,
  title,
  initialContent,
  flowBinding,
  plainText = false,
  readOnly = false,
  onClose,
  onExited
}: {
  open: boolean
  nodeId: string
  title: string
  initialContent: string
  flowBinding?: StudioFlowBinding
  plainText?: boolean
  readOnly?: boolean
  onClose: () => void
  onExited: () => void
}) {
  const [mounted, setMounted] = useState(false)
  const workspaceRef = useRef<HTMLDivElement>(null)
  const presence = useStudioPanelPresence(open)
  const [mode, setMode] = useState<WorkspaceMode>('view')
  const [baseline, setBaseline] = useState(initialContent)
  const [draft, setDraft] = useState(initialContent)
  const [references, setReferences] = useState<EditorTextSelection[]>([])
  const [selectionHint, setSelectionHint] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const scriptPaneRef = useRef<HTMLDivElement>(null)
  const openedNode = useRef<string | null>(null)
  const lastExternalContent = useRef(initialContent)
  const [externalConflict, setExternalConflict] = useState(false)
  const canvasRuntime = useCanvasProjectRuntime()
  const saveScript = useStudioScriptNodeSave(nodeId, flowBinding, plainText)
  const canEdit = !readOnly && (!canvasRuntime || Boolean(flowBinding) || canvasRuntime.canEdit)
  const contentLabel = plainText ? 'Text' : 'Script'

  const globalSetting = useCreationStore((state) => state.formData.globalSetting)
  const workTitle = useCreationStore((state) => state.workTitle)
  const currentProjectId = useCreationStore((state) => state.currentProjectId)
  const currentEpisodeId = useCreationStore((state) => state.currentEpisodeId)
  const currentProjectType = useCreationStore((state) => state.currentProjectType)

  const bindingScope = useMemo(
    () => resolveStudioScriptScopeFromBinding(flowBinding),
    [flowBinding]
  )
  const projectId = bindingScope.projectId ?? (currentProjectId && currentProjectId > 0 ? currentProjectId : null)
  const episodeId =
    bindingScope.episodeId ??
    (currentProjectType === 'movie' ? 0 : currentEpisodeId ?? null)
  const sharedAgentScope = useStudioStoryScriptAgent()
  const matchingSharedAgentScope =
    sharedAgentScope &&
    sharedAgentScope.projectId === projectId &&
    sharedAgentScope.episodeId === episodeId
      ? sharedAgentScope
      : null

  const projectStyle = useMemo(() => {
    const selectedName = String(globalSetting.selectedStyle?.name || '').trim()
    return [selectedName || globalSetting.style, globalSetting.selectedStyle?.promptText]
      .map((value) => String(value || '').trim())
      .filter(Boolean)
      .join('\n')
      .slice(0, 2000)
  }, [globalSetting.selectedStyle?.name, globalSetting.selectedStyle?.promptText, globalSetting.style])

  const localAgent = useStoryScriptAgent({
    projectId,
    episodeId,
    projectTitle: workTitle || globalSetting.title || title || 'Untitled work',
    projectStyle,
    enabled: open && canEdit && matchingSharedAgentScope == null && !(canvasRuntime?.project && !flowBinding)
  })
  const agent = matchingSharedAgentScope?.agent ?? localAgent

  const dirty = draft !== baseline
  const agentReady = Boolean(projectId)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!open && !presence.rendered) onExited()
  }, [onExited, open, presence.rendered])

  useEffect(() => {
    const root = workspaceRef.current
    if (!open || !mounted || !root) return
    const previous = document.activeElement
    root.focus({ preventScroll: true })
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected
        && (document.activeElement === document.body || root.contains(document.activeElement))) {
        previous.focus({ preventScroll: true })
      }
    }
  }, [mounted, open])

  useEffect(() => {
    if (!open) { openedNode.current = null; return }
    if (openedNode.current !== nodeId) {
      openedNode.current = nodeId; lastExternalContent.current = initialContent
      setBaseline(initialContent); setDraft(initialContent); setMode('view')
      setReferences([]); setSelectionHint(null); setExternalConflict(false)
      return
    }
    if (lastExternalContent.current === initialContent) return
    lastExternalContent.current = initialContent
    if (initialContent === draft || initialContent === draft.trim()) return
    if (draft !== baseline) { setExternalConflict(true); return }
    setBaseline(initialContent); setDraft(initialContent)
    setReferences([]); setSelectionHint(null); setExternalConflict(false)
  }, [initialContent, open, nodeId, baseline, draft])

  const requestClose = useCallback(() => {
    if (dirty) {
      Modal.confirm({
        title: 'Discard unsaved changes?',
        content: `This ${contentLabel} has unsaved changes that will be lost on close.`,
        okText: 'Discard',
        cancelText: 'Keep editing',
        className: 'create-flow-modal',
        onOk: onClose
      })
      return
    }
    onClose()
  }, [contentLabel, dirty, onClose])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') requestClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, requestClose])

  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [open])

  const addReferenceFromSelection = useCallback(() => {
    const root = scriptPaneRef.current
    if (!root) return
    const selection = readPlainTextSelectionFromElement(root, draft)
    if (!selection) {
      message.info('Select the passage to annotate on the left first')
      return
    }
    if (references.some((item) => editorTextSelectionKey(item) === editorTextSelectionKey(selection))) {
      message.info('This selection is already annotated')
      return
    }
    if (references.some((item) => storyScriptAgentReferencesOverlap(item, selection))) {
      message.warning('Overlaps an existing annotation, select again')
      return
    }
    setReferences((current) => normalizeStoryScriptAgentReferences([...current, selection]))
    setSelectionHint(formatEditorSelectionLocation(selection))
    window.getSelection()?.removeAllRanges()
  }, [draft, references])

  const applyAgentScript = useCallback(
    (raw: string, agentReferences?: EditorTextSelection[]) => {
      const normalizedReferences = normalizeStoryScriptAgentReferences(agentReferences ?? references)
      if (normalizedReferences.length) {
        let replacements
        if (normalizedReferences.length === 1) {
          replacements = [
            {
              selection: normalizedReferences[0],
              replacement: htmlToPlainText(scriptApiTextToEditorHtml(raw))
            }
          ]
        } else {
          const parsed = parseStoryScriptAgentReplacements(raw, normalizedReferences.length)
          if (!parsed) {
            message.warning('The Agent did not return complete results for all annotations. Add requirements and regenerate.')
            return
          }
          replacements = parsed.map((item) => ({
            selection: normalizedReferences[item.referenceIndex],
            replacement: htmlToPlainText(scriptApiTextToEditorHtml(item.replacement))
          }))
        }
        const applySelections = () => {
          const { result, text } = applyPlainTextReplacements(draft, replacements)
          if (result === 'applied') {
            setDraft(text)
            setMode('edit')
            setReferences([])
            setSelectionHint(null)
            message.success(
              normalizedReferences.length > 1
                ? `Applied ${normalizedReferences.length} annotations to the draft`
                : 'Selected passage replaced'
            )
            return
          }
          if (result === 'stale') {
            message.warning('Original selection changed, select again')
            return
          }
          message.warning('The Agent has not returned replacement content yet')
        }
        Modal.confirm({
          title:
            normalizedReferences.length > 1
              ? `Apply ${normalizedReferences.length} annotations?`
              : 'Replace the selected script passage?',
          content: 'This updates the draft on the left; click "Save" to sync to the node.',
          okText: 'Apply',
          cancelText: 'Cancel',
          className: 'create-flow-modal',
          onOk: applySelections
        })
        return
      }

      const nextHtml = scriptApiTextToEditorHtml(raw)
      if (!nextHtml) {
        message.warning('The Agent document has nothing to apply yet')
        return
      }
      const maxLength =
        currentProjectType === 'series'
          ? STORY_SCRIPT_MAX_CHARS_SERIES
          : STORY_SCRIPT_MAX_CHARS_MOVIE
      if (htmlPureTextCharCount(nextHtml) > maxLength) {
        message.warning(`Generated content exceeds the ${maxLength.toLocaleString('en-US')}-character script limit. Shorten it first.`)
        return
      }
      const nextText = htmlToPlainText(nextHtml)
      const apply = () => {
        setDraft(nextText)
        setMode('edit')
        setReferences([])
        setSelectionHint(null)
        message.success('Brought into the draft; click "Save" after checking')
      }
      if (isHtmlContentEmpty(draft)) {
        apply()
        return
      }
      Modal.confirm({
        title: 'Replace current draft?',
        content: 'The Agent document overwrites the draft; it is written to the node only after saving.',
        okText: 'Apply',
        cancelText: 'Cancel',
        className: 'create-flow-modal',
        onOk: apply
      })
    },
    [currentProjectType, draft, references]
  )

  const handleSave = useCallback(async () => {
    if (!canEdit || !dirty || saving || externalConflict) return
    setSaving(true)
    try {
      const ok = await saveScript(draft)
      if (!ok) return
      setBaseline(draft.trim())
      setDraft(draft.trim())
      setMode('view')
    } finally {
      setSaving(false)
    }
  }, [canEdit, dirty, draft, externalConflict, saveScript, saving])

  if (!presence.rendered || !mounted) return null

  return createPortal(
    <div ref={workspaceRef} className="studio-script-workspace" role="dialog" tabIndex={-1}
      aria-modal={open || undefined} aria-hidden={presence.exiting || undefined} inert={presence.exiting}
      data-text-workspace-exiting={presence.exiting ? '' : undefined}
      aria-label={`${title} · ${plainText ? 'Text workspace' : 'Script workspace'}`}>
      <div className="studio-script-workspace__toolbar">
        {mode === 'view' ? (
          <>
            <Button
              type="text"
              icon={<CopyOutlined />}
              aria-label={`Copy ${contentLabel}`}
              onClick={() => void copyStudioScriptText(draft, title)}
            />
            {canEdit ? <Button type="text" icon={<EditOutlined />} aria-label={`Edit ${contentLabel}`}
              onClick={() => setMode('edit')} /> : null}
          </>
        ) : (
          <>
            <Button
              type="text"
              onClick={() => {
                setDraft(baseline)
                setMode('view')
                setReferences([])
                setSelectionHint(null)
              }}
            >
              Cancel editing
            </Button>
            <Button type="primary" disabled={!canEdit || !dirty || saving || externalConflict} loading={saving} onClick={() => void handleSave()}>
              Save
            </Button>
          </>
        )}
        <Button type="text" icon={<CloseOutlined />} aria-label="Close" onClick={requestClose} />
      </div>

      <div className="studio-script-workspace__body">
        <section className="studio-script-workspace__script-pane">
          <header className="studio-script-workspace__script-head">
            <strong>{title}</strong>
            {mode === 'view' && canEdit ? (
              <button type="button" className="studio-script-workspace__annotate" onClick={addReferenceFromSelection}>
                <HighlightOutlined />
                Annotate selection
              </button>
            ) : mode === 'edit' && canEdit ? (
              <span className="studio-script-workspace__edit-hint">Edit the text directly; save writes it to the node</span>
            ) : null}
          </header>
          {externalConflict ? <div role="alert" className="studio-script-workspace__selection-hint">
            <p>Node text was updated. Your unsaved draft is kept; resolve the conflict.</p>
            <Button size="small" onClick={() => Modal.confirm({ title: 'Load the latest node text?', content: 'The unsaved draft will be replaced; copy what you need first.', okText: 'Load latest', cancelText: 'Keep draft', className: 'create-flow-modal', onOk: () => { setBaseline(initialContent); setDraft(initialContent); setExternalConflict(false); setReferences([]); setSelectionHint(null); setMode('view') } })}>Load latest</Button>
          </div> : null}
          {selectionHint ? (
            <p className="studio-script-workspace__selection-hint">Selected: {selectionHint}</p>
          ) : null}
          {references.length ? (
            <div className="studio-script-workspace__reference-chips">
              {references.map((reference, index) => (
                <button
                  key={editorTextSelectionKey(reference)}
                  type="button"
                  onClick={() =>
                    setReferences((current) => current.filter((item) => item !== reference))
                  }
                >
                  Annotation {index + 1} · {formatEditorSelectionLocation(reference)}
                </button>
              ))}
            </div>
          ) : null}
          {mode === 'view' ? (
            <div ref={scriptPaneRef} className="studio-script-workspace__script-view">
              {draft}
            </div>
          ) : (
            <textarea
              className="studio-script-workspace__script-editor"
              aria-label={`Edit ${contentLabel}`}
              readOnly={!canEdit}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              spellCheck={false}
            />
          )}
        </section>

        <section className="studio-script-workspace__agent-pane">
          {!canEdit ? null : canvasRuntime?.project && !flowBinding ? (
            <StudioCanvasScriptAgentPanel key={nodeId} nodeId={nodeId} title={title} draft={draft} baseline={baseline}
              references={references} draftBlocked={dirty || saving || externalConflict} onTargetLocated={requestClose} />
          ) : agentReady ? (
            <StoryScriptAgentPanel
              runtimeFeedbackEnabled
              open
              onClose={() => undefined}
              skills={agent.skills}
              selectedSkillCode={agent.selectedSkillCode}
              onSkillChange={agent.selectSkill}
              selectedModelCode={agent.selectedModelCode}
              onModelChange={agent.selectModel}
              skillsLoading={agent.skillsLoading}
              skillsError={agent.skillsError}
              onSkillsRequest={() => { void agent.loadSkills() }}
              messages={agent.messages}
              conversationScopeKey={`script-node:${nodeId}:${agent.selectedSkillCode || 'default'}`}
              sending={agent.sending}
              paused={agent.paused}
              statusText={agent.statusText}
              lastError={agent.lastError}
              canRetry={agent.canRetry}
              canStop={agent.canStop}
              stopping={agent.stopping}
              onRetry={agent.retry}
              onStop={() => void agent.stop()}
              onResumeReceiving={agent.resumeReceiving}
              onSend={agent.send}
              onSubmitInputRequest={agent.submitInputRequest}
              references={references}
              onReferencesChange={setReferences}
              onApplyScript={applyAgentScript}
              emptyHint="Describe how to change the script, or select a passage on the left and request annotations here."
            />
          ) : (
            <div className="studio-script-workspace__agent-empty">
              <strong>Agent unavailable</strong>
              <p>This is a local script node. Link a project to use the Agent for edits, annotations and regeneration.</p>
              <p>You can still edit on the left and save to the node.</p>
            </div>
          )}
        </section>
      </div>
    </div>,
    document.body
  )
}
