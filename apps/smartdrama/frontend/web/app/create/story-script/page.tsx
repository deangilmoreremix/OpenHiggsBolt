'use client'

/** 原 pages/create/story-script.vue（definePageMeta layout:'create'）：剧本创作步骤薄页面 */

import { useScriptLimits } from '@/hooks/useScriptLimits'
import { Suspense, useCallback, useEffect, useId, useRef, useState } from 'react'
import { message, Modal } from 'antd'
import dynamic from 'next/dynamic'
import { StoryScript, type StoryScriptHandle } from '~/components/steps/StoryScript'
import { useRouteLike } from '~/hooks/useRouteLike'
import { useCreationStore } from '~/stores/creation'
import { readHomeScreenplayRequest, type HomeScreenplayRequest } from '~/utils/homeComposerScreenplay'
import { isPublicProjectPreviewQuery } from '~/utils/publicProjectPreviewNavigation'
import {
  htmlToPlainText,
  htmlPureTextCharCount,
  isHtmlContentEmpty,
  scriptApiTextToEditorHtml,
} from '~/utils/htmlPlain'
import {
  formatEditorSelectionLocation,
  type EditorTextReplacement,
  type EditorTextSelection
} from '~/utils/quill/editorTextSelection'
import {
  editorTextSelectionKey,
  normalizeStoryScriptAgentReferences,
  parseStoryScriptAgentReplacements,
  storyScriptAgentReferencesOverlap
} from '~/utils/storyScriptAgentReference'
import '~/components/steps/story-script-agent/story-script-agent.css'

const StoryScriptEditConversation = dynamic(
  () => import('~/components/steps/story-script-agent/StoryScriptEditConversation').then(module => module.StoryScriptEditConversation),
  { ssr: false, loading: () => <p role="status">Loading script chat…</p> },
)

function StoryScriptStepClient() {
  const storyScriptRef = useRef<StoryScriptHandle | null>(null)
  const [agentState, setAgentState] = useState<'idle' | 'open' | 'collapsed'>('idle')
  const [homeLaunch, setHomeLaunch] = useState<{ projectId: number; request: HomeScreenplayRequest } | null>(null)
  const agentPanelId = useId()
  const agentTriggerId = `${agentPanelId}-trigger`
  function openAgent() {
    setAgentState('open')
    window.requestAnimationFrame(() => document.getElementById(agentPanelId)?.focus({ preventScroll: true }))
  }
  const [agentReferenceState, setAgentReferenceState] = useState<{
    projectId: number | null
    episodeId: number | null
    selections: EditorTextSelection[]
  } | null>(null)
  const route = useRouteLike()
  const content = useCreationStore((s) => s.formData.storyScript.content)
  const currentProjectId = useCreationStore((s) => s.currentProjectId)
  const currentEpisodeId = useCreationStore((s) => s.currentEpisodeId)
  const scriptLimits = useScriptLimits()
  const currentProjectType = useCreationStore((s) => s.currentProjectType)
  const routeProjectId = Number(route.query.projectId ?? route.query.id ?? route.query.workId)
  const projectId =
    Number.isFinite(routeProjectId) && routeProjectId > 0
      ? routeProjectId
      : currentProjectId && currentProjectId > 0
        ? currentProjectId
        : null
  const storeMatchesProject = projectId != null && currentProjectId === projectId
  const routeEpisodeId = Number(route.query.episodeId)
  const episodeId =
    storeMatchesProject && currentProjectType === 'movie'
      ? 0
      : route.query.episodeId != null && Number.isFinite(routeEpisodeId) && routeEpisodeId >= 0
        ? routeEpisodeId
        : storeMatchesProject && currentEpisodeId != null && currentEpisodeId > 0
          ? currentEpisodeId
          : null
  const currentScriptScope = storeMatchesProject && episodeId != null
    && (currentProjectType === 'movie' ? episodeId === 0 : currentEpisodeId === episodeId)
  const isPublicPreview = isPublicProjectPreviewQuery(route.query)
  useEffect(() => {
    if (!currentScriptScope || projectId == null || episodeId !== 0 || isPublicPreview) return
    const request = readHomeScreenplayRequest(projectId)
    if (request) setHomeLaunch({ projectId, request })
  }, [currentScriptScope, projectId, episodeId, isPublicPreview])
  const initialRequest = currentScriptScope && episodeId === 0 && !isPublicPreview
    && homeLaunch?.projectId === projectId ? homeLaunch.request : undefined
  const panelState = agentState === 'idle' && initialRequest ? 'open' : agentState
  const focusScriptEditor = useCallback(() => storyScriptRef.current?.focusEditor() ?? false, [])
  const agentReferences =
    agentReferenceState?.projectId === projectId && agentReferenceState.episodeId === episodeId
      ? agentReferenceState.selections
      : []
  function onUpdate(v: string) {
    useCreationStore.getState().updateFormData({ storyScript: { content: v } })
  }

  function addAgentReference(selection: EditorTextSelection) {
    const existing = agentReferences
    if (
      existing.some(
        (reference) => editorTextSelectionKey(reference) === editorTextSelectionKey(selection)
      )
    ) {
      openAgent()
      return
    }
    if (existing.some((reference) => storyScriptAgentReferencesOverlap(reference, selection))) {
      message.warning('This selection overlaps an existing annotation. Choose a non-overlapping passage.')
      return
    }
    setAgentReferenceState({
      projectId,
      episodeId,
      selections: normalizeStoryScriptAgentReferences([...existing, selection])
    })
    openAgent()
  }

  function applyAgentScript(raw: string, references?: EditorTextSelection[]) {
    const stillOpen = () => {
      const current = useCreationStore.getState()
      return projectId != null && episodeId != null && current.currentProjectId === projectId
        && (current.currentProjectType === 'movie' ? 0 : current.currentEpisodeId) === episodeId
    }
    const assertCurrentScript = () => {
      if (!stillOpen()) throw new Error('The open script has changed. Return to the original script before applying.')
    }
    const normalizedReferences = normalizeStoryScriptAgentReferences(references)
    if (normalizedReferences.length) {
      let replacements: EditorTextReplacement[]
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
        assertCurrentScript()
        const result =
          storyScriptRef.current?.applyAgentSelectionEdits(replacements) ?? 'unavailable'
        if (result === 'applied') {
          message.success(
            normalizedReferences.length > 1
              ? `Applied ${normalizedReferences.length} script annotations`
              : 'Selected script passage replaced'
          )
          return
        }
        if (result === 'stale') {
          message.warning('At least one original selection has changed. Reselect it before applying.')
          return
        }
        if (result === 'limit') {
          message.warning('Replacing would exceed the current script length limit')
          return
        }
        if (result === 'empty') {
          message.warning('The Agent has not returned replacement content yet')
          return
        }
        message.warning('The editor is not ready yet, please try again later')
      }
      Modal.confirm({
        title:
          normalizedReferences.length > 1
            ? `Apply ${normalizedReferences.length} script annotations?`
            : 'Replace the selected script passage?',
        content:
          normalizedReferences.length > 1
            ? 'Every selection is checked against its original text first; if any has changed, nothing will be modified.'
            : `${formatEditorSelectionLocation(normalizedReferences[0])}: the original text is checked before replacing, to avoid overwriting later edits.`,
        okText: 'Replace',
        cancelText: 'Cancel',
        onOk: applySelections
      })
      return
    }
    const nextHtml = scriptApiTextToEditorHtml(raw)
    if (!nextHtml) {
      message.warning('The Agent document has nothing to apply yet')
      return
    }
    const maxLength = currentProjectType === 'series' ? scriptLimits?.episodeMaxChars : scriptLimits?.movieMaxChars
    if (maxLength !== undefined && htmlPureTextCharCount(nextHtml) > maxLength) {
      message.warning(`Generated content exceeds the ${maxLength.toLocaleString('en-US')}-character script limit. Shorten it first.`)
      return
    }
    const apply = () => {
      assertCurrentScript()
      if (useCreationStore.getState().formData.storyScript.content !== content) throw new Error('The current script has changed. Confirm again before applying.')
      onUpdate(nextHtml)
      message.success('Applied to the current script')
    }
    if (isHtmlContentEmpty(content) && stillOpen()) {
      apply()
      return
    }
    Modal.confirm({
      title: 'Replace the current script?',
      content: 'Applying the Agent document will overwrite the editor\'s existing content.',
      okText: 'Apply',
      cancelText: 'Cancel',
      onOk: apply
    })
  }

  return (
    <div className="story-script-agent-layout">
      <div className="story-script-agent-layout__editor">
        <StoryScript
          ref={storyScriptRef}
          value={content}
          onChange={onUpdate}
          agentOpen={panelState === 'open'}
          agentPanelId={agentPanelId}
          agentTriggerId={agentTriggerId}
          onAgentToggle={openAgent}
          onAgentReference={addAgentReference}
        />
      </div>
      {panelState !== 'idle' ? <StoryScriptEditConversation
        id={agentPanelId}
        state={panelState}
        projectId={currentScriptScope ? projectId : null}
        episodeId={currentScriptScope ? episodeId : null}
        references={agentReferences}
        scriptEmpty={isHtmlContentEmpty(content)}
        initialRequest={initialRequest}
        onClearReferences={() => setAgentReferenceState(null)}
        onApplyHistoricalScript={applyAgentScript}
        onLocateEditor={focusScriptEditor}
        onClose={() => {
          setAgentState('collapsed')
          window.requestAnimationFrame(() => document.getElementById(agentTriggerId)?.focus({ preventScroll: true }))
        }}
      /> : null}
    </div>
  )
}

export default function StoryScriptStepPage() {
  return (
    <Suspense fallback={null}>
      <StoryScriptStepClient />
    </Suspense>
  )
}
