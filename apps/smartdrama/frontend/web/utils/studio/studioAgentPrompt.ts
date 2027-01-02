import { canGenerateStudioNode, useStudioUiStore } from '@/stores/studioUi'
import {
  advanceStudioAgentThinkingStep,
  buildStudioAgentThinkingSteps,
  type AgentThinkingStep
} from '@/utils/agentThinkingSteps'
import { answerStudioConversation, beginStudioConversation } from './studioConversation'
import { startSmartEditJob, type SmartEditJobOptions } from './smartEditJob'

const STUDIO_REASONING_STEP_DELAY_MS = 140

export interface StudioAgentPromptOptions {
  smartEdit?: SmartEditJobOptions
  wait?: (milliseconds: number) => Promise<void>
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => globalThis.setTimeout(resolve, milliseconds))
}

function reasoningLinesFromSteps(steps: AgentThinkingStep[]): string {
  return steps
    .filter((step) => step.status === 'done' || step.status === 'active')
    .map((step) => step.label)
    .join('\n')
}

function replyWithoutGeneration(referenceCount: number, activeTitle?: string): string {
  if (referenceCount > 1) {
    return `Brought in ${referenceCount} nodes as context. I'll suggest arrangement without changing their prompts.`
  }
  if (activeTitle) {
    return `Focused on "${activeTitle}". It can't generate directly; I'll use it as context.`
  }
  return 'This suggestion can become a note node, or pick an image, video, text or voice node to run.'
}

function handleConversationPlanning(content: string): boolean {
  const store = useStudioUiStore.getState()
  const hasCanvasContext = store.chatContextNodeIds.length > 0 || Boolean(store.activeNodeId)
  if (hasCanvasContext) return false
  const current = store.conversation
  if (current.phase === 'idle' || current.phase === 'completed' || current.phase === 'failed') {
    store.addMessage({ role: 'user', content })
    store.setConversation(beginStudioConversation(content))
    store.addMessage({
      role: 'assistant',
      content: 'I\'ll plan the whole pipeline first. How long should the final video be? Custom duration is fine.',
      quickReplies: [
        { label: '15 s', value: '15 seconds' },
        { label: '30 s', value: '30 seconds' },
        { label: '1 min', value: '1 minute' }
      ],
      quickReplyField: 'durationSeconds'
    })
    return true
  }
  if (current.phase !== 'clarifying') return false

  store.addMessage({ role: 'user', content })
  const next = answerStudioConversation(current, content)
  store.setConversation(next)
  if (next === current) {
    store.addMessage({
      role: 'assistant',
      content: 'Give a clear duration, e.g. "45 seconds" or "2 minutes".',
      quickReplies: [
        { label: '15 s', value: '15 seconds' },
        { label: '30 s', value: '30 seconds' },
        { label: '1 min', value: '1 minute' }
      ],
      quickReplyField: 'durationSeconds'
    })
    return true
  }
  if (next.pendingField === 'style') {
    store.addMessage({
      role: 'assistant',
      content: 'Duration noted. Choose a visual style or describe your own.',
      quickReplies: [
        { label: 'Cinematic live action', value: 'Cinematic live action' },
        { label: 'Chinese-style animation', value: 'Chinese-style animation' },
        { label: 'Anime style', value: 'Anime style' }
      ],
      quickReplyField: 'style'
    })
    return true
  }
  const totalCredits = next.planSteps.reduce((sum, step) => sum + (step.credits ?? 0), 0)
  store.addMessage({
    role: 'assistant',
    content: `Plan ready: ${next.parameters.durationSeconds ?? 0} s · ${next.parameters.style}. Script → characters/scenes/props → storyboard → video; each stage confirmable, estimated ${totalCredits} credits.`,
    actions: [
      { id: 'confirm_plan', label: 'Confirm and build', primary: true },
      { id: 'revise_plan', label: 'Adjust plan' }
    ]
  })
  return true
}

export async function submitStudioAgentPrompt(
  content: string,
  generateNode?: (nodeId: string) => void | Promise<boolean>,
  options: StudioAgentPromptOptions = {}
): Promise<string[]> {
  const trimmed = content.trim()
  if (!trimmed) return []

  const store = useStudioUiStore.getState()
  const active = store.nodes.find((node) => node.id === store.activeNodeId)
  const onlyReference = store.chatContextNodeIds.length === 1 ? store.nodes.find((node) => node.id === store.chatContextNodeIds[0]) : undefined
  const editNode = active?.data.kind === 'smart_edit' ? active : onlyReference?.data.kind === 'smart_edit' ? onlyReference : undefined
  if (editNode) {
    store.addMessage({ role: 'user', content: trimmed, nodeIds: [editNode.id] })
    const result = await startSmartEditJob(editNode.id, trimmed, { generateNode, ...options.smartEdit })
    if (!result.ok && result.message) store.addMessage({ role: 'assistant', content: result.message, nodeIds: [editNode.id] })
    return result.ok ? [editNode.id] : []
  }
  if (store.messages.some((item) => item.status === 'thinking' || item.status === 'generating')) {
    return []
  }
  if (handleConversationPlanning(trimmed)) return []
  const scopeKey = store.scopeKey
  const contextIds = store.chatContextNodeIds.length
    ? store.chatContextNodeIds
    : store.activeNodeId ? [store.activeNodeId] : []
  const references = store.nodes
    .filter((node) => contextIds.includes(node.id))
    .map((node) => ({ id: node.id, title: node.data.title, kind: node.data.kind }))
  const generatedIds = references
    .map((reference) => reference.id)
    .filter((nodeId) => canGenerateStudioNode(store.nodes.find((node) => node.id === nodeId)))

  store.addMessage({
    role: 'user',
    content: trimmed,
    nodeIds: references.map((item) => item.id),
    nodeReferences: references
  })

  const thinkingStartedAt = new Date().toISOString()
  const plannedSteps = buildStudioAgentThinkingSteps(trimmed, references.length, generatedIds.length)
  const assistantMessageId = store.addMessage({
    role: 'assistant',
    content: '',
    reasoning: '',
    thinkingSteps: advanceStudioAgentThinkingStep(plannedSteps, 0),
    thinkingStartedAt,
    status: 'thinking',
    actionable: false,
    nodeIds: references.map((item) => item.id),
    nodeReferences: references
  })
  const delay = options.wait ?? wait

  for (let index = 0; index < plannedSteps.length; index += 1) {
    await delay(STUDIO_REASONING_STEP_DELAY_MS)
    const currentStore = useStudioUiStore.getState()
    if (currentStore.scopeKey !== scopeKey) return []
    const nextSteps = advanceStudioAgentThinkingStep(plannedSteps, index + 1)
    currentStore.updateMessage(assistantMessageId, {
      thinkingSteps: nextSteps,
      reasoning: reasoningLinesFromSteps(nextSteps.filter((step) => step.status === 'done'))
    })
  }

  const currentStore = useStudioUiStore.getState()
  if (currentStore.scopeKey !== scopeKey) return []
  const thinkingCompletedAt = new Date().toISOString()
  const completedSteps = plannedSteps.map((step) => ({ ...step, status: 'done' as const }))

  if (!generatedIds.length) {
    currentStore.updateMessage(assistantMessageId, {
      status: 'complete',
      thinkingSteps: completedSteps,
      thinkingCompletedAt,
      reasoning: reasoningLinesFromSteps(completedSteps),
      content: replyWithoutGeneration(
        references.length,
        references.length === 1 ? references[0]?.title : undefined
      ),
      actionable: true
    })
    return []
  }

  currentStore.updateMessage(assistantMessageId, {
    status: 'generating',
    thinkingSteps: completedSteps,
    thinkingCompletedAt,
    reasoning: reasoningLinesFromSteps(completedSteps),
    content: `Done thinking, generating ${generatedIds.length} reference nodes…`
  })
  const results = await Promise.all(generatedIds.map(async (nodeId) => {
    const latestStore = useStudioUiStore.getState()
    if (latestStore.scopeKey !== scopeKey) return false
    latestStore.updateNodeData(nodeId, { prompt: trimmed })
    try {
      return Boolean(await generateNode?.(nodeId))
    } catch {
      return false
    }
  }))

  const completedStore = useStudioUiStore.getState()
  if (completedStore.scopeKey !== scopeKey) return []
  const successCount = results.filter(Boolean).length
  const failedCount = generatedIds.length - successCount
  completedStore.updateMessage(assistantMessageId, {
    status: failedCount === generatedIds.length ? 'failed' : 'complete',
    content: failedCount
      ? `${successCount} reference nodes done, ${failedCount} failed; retry on node or task area.`
      : `Generated ${successCount} reference nodes as requested.`,
    actionable: true
  })
  return generatedIds
}
