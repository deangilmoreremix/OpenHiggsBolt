'use client'

import { useCallback } from 'react'
import { message } from 'antd'
import { STUDIO_NODE_META, STUDIO_SKILLS, STUDIO_TEMPLATES } from '@/config/studioMeta'
import {
  addStudioUnitChain,
  canGenerateStudioNode,
  createStudioTask,
  useStudioUiStore
} from '@/stores/studioUi'
import type {
  StudioAutonomyMode,
  StudioNodeData,
  StudioSkill,
  StudioTask
} from '@/types/studio'
import { mockStudioApi } from '@/utils/studio/mockStudioApi'
import { submitStudioAgentPrompt } from '@/utils/studio/studioAgentPrompt'
import { studioId } from '@/utils/studio/studioGraph'
import { useSmartEditGeneration } from './useSmartEditGeneration'
import { useCanvasProjectRuntime } from '@/components/studio/free/CanvasProjectRuntimeContext'
import { createDefaultDirectorScene } from '@/utils/studio/directorScene'
import { layoutStudioPipelineTemplate, studioPipelineAppendOffset } from '@/utils/studio/studioPipelineLayout'
import { selectStudioFlowStepNode } from '@/utils/studio/studioFlowNodeSelection'
import {
  isStudioLocalDemoEnabled,
  STUDIO_LOCAL_DEMO_UNAVAILABLE_MESSAGE
} from '@/utils/studio/studioRuntimeCapabilities'

const taskControllers = new Map<string, AbortController>()

export function cancelAllStudioMockTasks(): void {
  taskControllers.forEach((controller) => controller.abort())
  taskControllers.clear()
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Task failed, retry'
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

export function useStudioCommands() {
  const smartEditGenerate = useSmartEditGeneration()
  const canvasRuntime = useCanvasProjectRuntime()
  const generateNode = useCallback(async (nodeId: string, runId?: string): Promise<boolean> => {
    const store = useStudioUiStore.getState()
    const scopeKey = store.scopeKey
    const node = store.nodes.find((item) => item.id === nodeId)
    if (node?.data.flowBinding) {
      selectStudioFlowStepNode(node.data.flowBinding.step)
      message.info('Use real generation in the node dialog')
      return false
    }
    if (!isStudioLocalDemoEnabled()) {
      message.info(STUDIO_LOCAL_DEMO_UNAVAILABLE_MESSAGE)
      return false
    }
    if (!canGenerateStudioNode(node)) {
      message.info('This node organizes and references; no generation needed')
      return false
    }
    if (!node?.data.prompt.trim()) {
      message.warning('Enter a description first')
      return false
    }
    if (node.data.status === 'generating' || node.data.status === 'queued') {
      message.info('Node is generating; view or cancel in the task area')
      return false
    }

    const task = createStudioTask(`Generate · ${node.data.title}`, {
      nodeId,
      runId,
      stage: 'Model generating',
      progress: 18,
      status: 'running'
    })
    const controller = new AbortController()
    taskControllers.set(task.id, controller)
    store.upsertTask(task)
    store.updateNodeData(nodeId, { status: 'generating', errorMessage: undefined })

    try {
      const latestNode = useStudioUiStore.getState().nodes.find((item) => item.id === nodeId)
      if (!latestNode) throw new Error('Target node removed')
      const result = await mockStudioApi.generateNode(latestNode, controller.signal)
      const currentStore = useStudioUiStore.getState()
      if (currentStore.scopeKey !== scopeKey) return false
      if (!currentStore.nodes.some((item) => item.id === nodeId)) {
        currentStore.patchTask(task.id, {
          status: 'cancelled',
          stage: 'Target node removed',
          progress: 0
        })
        return false
      }
      const patch: Partial<StudioNodeData> = {
        status: 'success',
        mediaUrl: result.mediaUrl,
        resultSummary: result.summary,
        errorMessage: undefined
      }
      if (latestNode.data.kind === 'director') {
        const sceneId = latestNode.data.directorSceneId ?? studioId('director-scene')
        const currentScene = currentStore.directorScenes[sceneId] ?? createDefaultDirectorScene(sceneId)
        currentStore.setDirectorScene({
          ...currentScene,
          name: latestNode.data.title,
          previewImageUrl: result.mediaUrl,
          sourceNodeIds: [...new Set([
            ...(currentScene.sourceNodeIds ?? []),
            ...(latestNode.data.composerRefs?.flatMap((ref) => ref.nodeId ? [ref.nodeId] : []) ?? [])
          ])],
          updatedAt: new Date().toISOString()
        })
        patch.directorSceneId = sceneId
      }
      currentStore.updateNodeData(nodeId, patch)
      currentStore.patchTask(task.id, {
        status: 'succeeded',
        stage: 'Done',
        progress: 100,
        errorMessage: undefined
      })
      message.success(`${node.data.title} generated`)
      return true
    } catch (error: unknown) {
      const currentStore = useStudioUiStore.getState()
      if (currentStore.scopeKey !== scopeKey) return false
      if (isAbortError(error)) {
        currentStore.updateNodeData(nodeId, { status: 'empty', errorMessage: undefined })
        currentStore.patchTask(task.id, { status: 'cancelled', stage: 'Canceled', progress: 0 })
        return false
      }
      const detail = errorMessage(error)
      const latest = currentStore.nodes.find((item) => item.id === nodeId)
      const hasMedia = Boolean(latest?.data.mediaUrl?.trim())
      currentStore.updateNodeData(nodeId, {
        status: hasMedia ? 'success' : 'empty',
        errorMessage: undefined
      })
      currentStore.patchTask(task.id, {
        status: 'failed',
        stage: 'Generation failed',
        errorMessage: detail
      })
      message.error(`${node.data.title}: ${detail}`)
      return false
    } finally {
      taskControllers.delete(task.id)
    }
  }, [])

  const continuePipeline = useCallback(async (task: StudioTask) => {
    const store = useStudioUiStore.getState()
    if (store.studioMode === 'flow') {
      message.info('Workflow canvas tasks are run by the seven-step runtime')
      return
    }
    const scopeKey = store.scopeKey
    store.patchTask(task.id, { status: 'running', stage: 'Running generation', progress: 48 })
    const targets = store.nodes.filter(
      (node) => canGenerateStudioNode(node) && node.data.status !== 'success'
    )
    const batch = task.autonomyMode === 'ask' ? targets.slice(0, 1) : targets
    const completedNodeIds = [...(task.completedNodeIds ?? [])]
    const pipelineNodeCount = completedNodeIds.length + targets.length
    let lastAttemptSucceeded = false
    for (const node of batch) {
      const latestTask = useStudioUiStore.getState().tasks.find((item) => item.id === task.id)
      if (latestTask?.status === 'cancelled') return
      const succeeded = await generateNode(node.id, task.id)
      lastAttemptSucceeded = succeeded
      if (useStudioUiStore.getState().scopeKey !== scopeKey) return
      if (succeeded) completedNodeIds.push(node.id)
      useStudioUiStore.getState().patchTask(task.id, {
        completedNodeIds,
        progress: 48 + Math.round((completedNodeIds.length / Math.max(pipelineNodeCount, 1)) * 50)
      })
    }
    const currentStore = useStudioUiStore.getState()
    if (currentStore.scopeKey !== scopeKey) return
    const remaining = currentStore.nodes.filter(
      (node) => canGenerateStudioNode(node) && node.data.status !== 'success'
    )
    if (task.autonomyMode === 'ask' && remaining.length) {
      currentStore.patchTask(task.id, {
        status: 'waiting',
        stage: `Waiting to confirm next · ${remaining[0].data.title}`,
        completedNodeIds
      })
      currentStore.addMessage({
        role: 'assistant',
        content: lastAttemptSucceeded
          ? `"${batch[0].data.title}" done. Next is "${remaining[0].data.title}"; adjust parameters, then confirm in the task area.`
          : `"${batch[0]?.data.title ?? 'Current node'}" incomplete. Adjust and retry in the task area; it won't advance until it succeeds.`,
        actionable: true
      })
      return
    }
    const hasFailure = currentStore.tasks.some(
      (item) => item.runId === task.id && item.status === 'failed'
    )
    currentStore.patchTask(task.id, {
      status: hasFailure ? 'failed' : 'succeeded',
      stage: hasFailure ? 'Partially done, fixable' : 'Pipeline done',
      progress: 100,
      errorMessage: hasFailure ? 'Some nodes failed; successful results kept' : undefined
    })
    currentStore.addMessage({
      role: 'assistant',
      content: hasFailure
        ? 'Pipeline partially done. Successful nodes kept; run canvas check and fix only failures.'
        : 'Pipeline done. Adjust any node, or add composition references in the director desk.',
      actionable: true
    })
  }, [generateNode])

  const runPipeline = useCallback(async (prompt: string, mode: StudioAutonomyMode) => {
    const trimmed = prompt.trim()
    if (!trimmed) {
      message.warning('Describe what you want to create first')
      return false
    }
    if (useStudioUiStore.getState().studioMode === 'flow') {
      selectStudioFlowStepNode('story-script')
      message.info('Start real tasks in the workflow wizard or editor')
      return false
    }
    if (!isStudioLocalDemoEnabled()) {
      message.info(STUDIO_LOCAL_DEMO_UNAVAILABLE_MESSAGE)
      return false
    }
    const task = createStudioTask('Agent · short drama pipeline', {
      id: studioId('run'),
      stage: 'Analyzing input',
      progress: 8,
      status: 'running',
      autonomyMode: mode,
      completedNodeIds: []
    })
    const controller = new AbortController()
    taskControllers.set(task.id, controller)
    const store = useStudioUiStore.getState()
    const scopeKey = store.scopeKey
    store.upsertTask(task)
    store.addMessage({ role: 'user', content: trimmed })
    try {
      const result = await mockStudioApi.planPipeline(trimmed, controller.signal)
      const currentStore = useStudioUiStore.getState()
      if (currentStore.scopeKey !== scopeKey) return
      const pipelineTemplate = layoutStudioPipelineTemplate(STUDIO_TEMPLATES[0], currentStore.studioMode)
      currentStore.applyTemplate(
        pipelineTemplate,
        studioPipelineAppendOffset(currentStore.nodes, pipelineTemplate)
      )
      currentStore.addMessage({ role: 'assistant', content: result.summary, actionable: true })
      const needsConfirmation = mode !== 'auto'
      if (needsConfirmation) {
        currentStore.patchTask(task.id, {
          status: 'waiting',
          stage:
            mode === 'structure'
              ? 'Waiting to confirm structure'
              : mode === 'ask'
                ? 'Waiting to confirm next'
                : 'Waiting to confirm generation',
          progress: 38
        })
        message.info('Structure is on canvas; generation starts after confirmation')
        return true
      }
      await continuePipeline(task)
      return true
    } catch (error: unknown) {
      const currentStore = useStudioUiStore.getState()
      if (currentStore.scopeKey !== scopeKey) return
      if (isAbortError(error)) {
        currentStore.patchTask(task.id, { status: 'cancelled', stage: 'Canceled', progress: 0 })
        return
      }
      const detail = errorMessage(error)
      currentStore.patchTask(task.id, { status: 'failed', stage: 'Planning failed', errorMessage: detail })
      message.error(detail)
      return false
    } finally {
      taskControllers.delete(task.id)
    }
  }, [continuePipeline])

  const confirmPipeline = useCallback(async (taskId: string) => {
    const store = useStudioUiStore.getState()
    if (store.studioMode === 'flow') return
    const task = store.tasks.find((item) => item.id === taskId)
    if (!task || task.status !== 'waiting') return
    if (!isStudioLocalDemoEnabled()) {
      message.info(STUDIO_LOCAL_DEMO_UNAVAILABLE_MESSAGE)
      return
    }
    if (task.autonomyMode === 'ask') {
      store.setConversation({
        ...store.conversation,
        phase: 'executing',
        updatedAt: new Date().toISOString()
      })
    }
    await continuePipeline(task)
    if (task.autonomyMode !== 'ask') return
    const latestStore = useStudioUiStore.getState()
    const latestTask = latestStore.tasks.find((item) => item.id === taskId)
    latestStore.setConversation({
      ...latestStore.conversation,
      phase: latestTask?.status === 'succeeded'
        ? 'completed'
        : latestTask?.status === 'failed'
          ? 'failed'
          : 'paused',
      updatedAt: new Date().toISOString()
    })
  }, [continuePipeline])

  const cancelTask = useCallback((taskId: string) => {
    const store = useStudioUiStore.getState()
    if (store.studioMode === 'flow') {
      message.info('Workflow canvas only cancels via real tasks')
      return
    }
    const task = store.tasks.find((item) => item.id === taskId)
    if (!task || ['succeeded', 'failed', 'cancelled'].includes(task.status)) return
    taskControllers.get(taskId)?.abort()
    for (const child of store.tasks.filter((item) => item.runId === taskId)) {
      taskControllers.get(child.id)?.abort()
      store.patchTask(child.id, { status: 'cancelled', stage: 'Canceled with pipeline' })
      if (child.nodeId) store.updateNodeData(child.nodeId, { status: 'empty', errorMessage: undefined })
    }
    store.patchTask(taskId, { status: 'cancelled', stage: 'Canceled', progress: 0 })
    if (task.autonomyMode === 'ask') {
      const latest = useStudioUiStore.getState()
      latest.setConversation({
        ...latest.conversation,
        phase: 'paused',
        updatedAt: new Date().toISOString()
      })
    }
  }, [])

  const runSkill = useCallback((skill: StudioSkill) => {
    const store = useStudioUiStore.getState()
    if (store.studioMode === 'flow') {
      message.info('Workflow canvas doesn\'t run free canvas Skills; open the workflow node')
      return
    }
    if (skill.action === 'diagnose' || skill.action === 'quality_check') {
      const diagnostics = store.runDiagnostics()
      message.info(diagnostics.length ? `${diagnostics.length} improvements found` : 'Canvas looks good')
      return
    }
    if (skill.action === 'gen_assets') {
      store.applyTemplate(STUDIO_TEMPLATES[1], { x: store.nodes.length ? 90 : 0, y: 120 })
    } else if (skill.action === 'gen_unit_chain') {
      addStudioUnitChain(`Shot ${store.nodes.filter(
        (node) => node.data.kind === 'image' && node.data.imagePurpose === 'storyboard'
      ).length + 1}`)
    } else {
      const template = STUDIO_TEMPLATES[0]
      store.applyTemplate({
        ...template,
        nodes: template.nodes.filter((node) =>
          node.kind === 'storyboard_script' || node.imagePurpose === 'storyboard'
        ),
        edges: []
      })
    }
    store.addMessage({ role: 'assistant', content: `Skill "${skill.name}" applied; editable structure only.` })
    message.success(`${skill.name} applied to canvas`)
  }, [])

  const sendChat = useCallback(async (content: string) => {
    const trimmed = content.trim()
    const store = useStudioUiStore.getState()
    if (store.studioMode === 'flow') {
      message.info('Workflow chat is handled by the real wizard, no local mock')
      return []
    }
    const editTarget = store.nodes.find((node) => node.id === store.activeNodeId && node.data.kind === 'smart_edit')
      ?? (store.chatContextNodeIds.length === 1 ? store.nodes.find((node) => node.id === store.chatContextNodeIds[0] && node.data.kind === 'smart_edit') : undefined)
    if (editTarget?.data.kind === 'smart_edit') return submitStudioAgentPrompt(trimmed, undefined, { smartEdit: { generateNode: smartEditGenerate, canEdit: !canvasRuntime || (canvasRuntime.canEdit && canvasRuntime.canMutate && !canvasRuntime.nodeEditLockOwner(editTarget.id)) } })
    if (!isStudioLocalDemoEnabled()) {
      message.info(STUDIO_LOCAL_DEMO_UNAVAILABLE_MESSAGE)
      return []
    }
    const waitingPipeline = store.tasks.find(
      (task) => task.autonomyMode === 'ask' && task.status === 'waiting'
    )
    const hasCanvasContext = store.chatContextNodeIds.length > 0 || Boolean(store.activeNodeId)
    if (trimmed && waitingPipeline && !hasCanvasContext && store.conversation.phase === 'paused') {
      store.addMessage({ role: 'user', content: trimmed })
      if (/^(继续|确认|下一步|开始|可以)(执行|生成|继续)?[。！!\s]*$/.test(trimmed)) {
        await confirmPipeline(waitingPipeline.id)
        return []
      }
      const nextNode = store.nodes.find(
        (node) => canGenerateStudioNode(node) && node.data.status !== 'success'
      )
      if (!nextNode) {
        store.addMessage({ role: 'assistant', content: 'No pending nodes; start a new goal.' })
        return []
      }
      const adjustment = `Adjustment: ${trimmed}`
      store.updateNodeData(nextNode.id, {
        prompt: nextNode.data.prompt.trim()
          ? `${nextNode.data.prompt.trim()}\n${adjustment}`
          : adjustment
      })
      store.addMessage({
        role: 'assistant',
        content: `Adjustment written into next step "${nextNode.data.title}". Keep editing or send "continue" to run it.`,
        actionable: true
      })
      return []
    }
    return submitStudioAgentPrompt(trimmed, generateNode, { smartEdit: { generateNode: smartEditGenerate, canEdit: !canvasRuntime || (canvasRuntime.canEdit && canvasRuntime.canMutate) } })
  }, [confirmPipeline, generateNode, smartEditGenerate, canvasRuntime])

  const applyChatToActiveNode = useCallback((content: string) => {
    const store = useStudioUiStore.getState()
    const node = store.nodes.find((item) => item.id === store.activeNodeId)
    if (!node) {
      message.warning('Select a node on the canvas first')
      return
    }
    if (node.data.flowBinding) {
      selectStudioFlowStepNode(node.data.flowBinding.step)
      message.info('Edit workflow entities in the workflow editor')
      return
    }
    if (!STUDIO_NODE_META[node.data.kind].generatable) {
      message.info('This node has no generator; send content as a note node')
      return
    }
    store.updateNodeData(node.id, { prompt: content })
    message.success(`Applied to "${node.data.title}"`)
  }, [])

  const sendChatToCanvas = useCallback((content: string) => {
    const store = useStudioUiStore.getState()
    store.addNode('note', { x: 120 + store.nodes.length * 12, y: 420 }, {
      title: 'Agent suggestion',
      subtitle: content,
      zoneId: 'input'
    })
    message.success('Sent as note node')
  }, [])

  return {
    generateNode,
    runPipeline,
    confirmPipeline,
    cancelTask,
    runSkill,
    sendChat,
    applyChatToActiveNode,
    sendChatToCanvas,
    skills: STUDIO_SKILLS
  }
}
