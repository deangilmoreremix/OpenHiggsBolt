import { computeResourceStatusMessage } from '~/utils/compute/resourceWaitMessage'
import { assistantTaskPhase } from './assistantTaskPhase'
import type { AssistantArtifact, AssistantInputRequest, AssistantMessage, AssistantMessageReference, AssistantOperationApproval, AssistantRunStep, AssistantSessionSnapshot, AssistantTask } from '~/types/assistant-api'
import type { AssistantTargetEffect } from '~/types/assistant-effects'
import { canLocateAssistantEffect } from './assistantEffects'
import { assistantBudgetUnits } from './assistantBudget'
import { assistantOperationFailedPause } from './assistantPausedResume'
import { assistantArtifactIsDeliverable } from './assistantArtifactPresentation'
import { assistantExecutionStatus, assistantOperationTitle } from './assistantExecution'

export const assistantConversationTerminal = (status: string): boolean => ['COMPLETED', 'SUCCEEDED', 'FAILED', 'STOPPED', 'CANCELLED', 'FAILED_PRETASK', 'CANCELLED_PRETASK', 'SKIPPED'].includes(status)

export const assistantConversationReconciling = (status?: string, providerAcceptanceState?: string): boolean => status === 'RECONCILING' || providerAcceptanceState === 'UNKNOWN'

const reconciliationSubjects: Record<string, string> = {
  'aid.model.query': 'Available models',
  'aid.skill.resolve-version': 'Method version',
  'aid.skill.read-resource': 'Method file',
  'aid.agent.resolve-version': 'Guide version',
  'aid.agent.read-resource': 'Guide file',
  'aid.previz.preview': '3D preview',
  'aid.previz.render-preview': '3D preview',
  'aid.previz.build': '3D build',
  'aid.previz.build-scoped': '3D build',
  'canvas.node.read': 'Canvas content',
  'canvas.project.read': 'Project info',
  'canvas.story.project.inspect': 'Story project',
  'canvas.story.source.read': 'Story material',
  'canvas.story.artifact.read': 'Story content'
}

/** Name the operation being reconciled without inferring task submission or billing. */
export function assistantConversationReconciliationLabel(step?: AssistantRunStep): string {
  const resourceStatus = computeResourceStatusMessage(step)
  if (resourceStatus) return resourceStatus
  const subject = reconciliationSubjects[step?.toolCode || '']
  return `Verifying ${subject || 'Task'} status`
}

/** The snapshot owns queue state; a stream-begin event alone does not prove model reasoning. */
export function assistantConversationActiveAnalysis(snapshot: AssistantSessionSnapshot): AssistantRunStep | undefined {
  return [...snapshot.steps].reverse().find(step => (step.stepKind === 'MAIN_AGENT' || step.operationKind === 'ASSISTANT_DECISION')
    && !assistantConversationTerminal(step.status) && step.status !== 'DECISION_READY')
}

export function assistantConversationAnalysisTask(snapshot: AssistantSessionSnapshot, step?: AssistantRunStep): AssistantTask | undefined {
  return step?.mediaTaskId ? snapshot.tasks.find(task => task.taskId === step.mediaTaskId && task.stepId === step.stepId) : undefined
}

export function assistantConversationThinkingLive(snapshot: AssistantSessionSnapshot, streamLive: boolean, reasoningText: string): boolean {
  const run = snapshot.activeRun
  if (!run || !streamLive || !reasoningText.trim() || assistantConversationTerminal(run.status)
    || ['WAITING_INPUT', 'WAITING_APPROVAL', 'PAUSED', 'PAUSING', 'RECONCILING', 'STOPPING'].includes(run.status) || run.stopRequested) return false
  const step = assistantConversationActiveAnalysis(snapshot)
  if (step?.providerAcceptanceState === 'UNKNOWN' || step?.status === 'RECONCILING') return false
  const task = assistantConversationAnalysisTask(snapshot, step)
  return task?.status !== 'QUEUED' && (!task || !assistantConversationTerminal(task.status))
}

export function assistantConversationContextBlocked(snapshot: AssistantSessionSnapshot): boolean {
  if (snapshot.activeRun?.status === 'PAUSED' && snapshot.activeRun.pauseReason === 'OPERATION_PREPARATION_REJECTED'
    && snapshot.plan?.status === 'APPROVED') {
    const latest = [...snapshot.steps].reverse().find(step => step.planRevision === snapshot.plan?.revision)
    if (latest?.status === 'FAILED_PRETASK' && latest.providerAcceptanceState === 'NOT_SUBMITTED'
      && latest.errorCode === 'TOOL_PREPARATION_REFERENCE_CONTEXT_INVALID') return true
  }
  const step = assistantConversationActiveAnalysis(snapshot)
  return snapshot.activeRun?.status === 'PAUSED' && snapshot.activeRun.nextAction === 'REPLANNING_REQUIRED'
    && step?.status === 'READY' && !step.mediaTaskId && ['ASSISTANT_CONTEXT_STALE', 'ASSISTANT_SCOPE_DENIED'].includes(step.errorCode || '')
}

/** Operation failure pauses this run for explicit recovery; it is not a user pause or a terminal run. */
export function assistantConversationOperationFailed(snapshot: AssistantSessionSnapshot): boolean {
  return assistantOperationFailedPause(snapshot)
}

/** The deployed service permits refresh only at approval/pause; stale input cannot suspend. */
export function assistantContextRecoveryAction(snapshot: AssistantSessionSnapshot): 'REFRESH' | 'END_QUESTION' | 'UNAVAILABLE' {
  const run = snapshot.activeRun
  if (!run || run.stopRequested) return 'UNAVAILABLE'
  if (['WAITING_APPROVAL', 'PAUSED'].includes(run.status)) return 'REFRESH'
  return run.status === 'WAITING_INPUT' && run.allowedActions.includes('STOP') ? 'END_QUESTION' : 'UNAVAILABLE'
}

/** Older failed attempts remain visible in history but cannot override a later recovered step. */
export function assistantConversationLatestStepFailed(snapshot: AssistantSessionSnapshot): boolean {
  const latest = snapshot.steps.at(-1)
  return !!latest && ['FAILED', 'FAILED_PRETASK'].includes(latest.status)
}

export function assistantConversationPreparingAutomatically(run?: AssistantSessionSnapshot['activeRun']): boolean {
  return run?.status === 'WAITING_APPROVAL' && run.automaticTextExecution === true
    && ['INITIAL_PLANNING_REQUIRED', 'REPLANNING_REQUIRED', 'CONTINUE_AGENT_REQUIRED'].includes(run.nextAction || '')
}

/** Waiting for another assistant decision is distinct from an actual generation quote. */
export function assistantConversationRunStage(snapshot: AssistantSessionSnapshot, thinkingLive: boolean, hasReasoning: boolean, analysisStreamStatus?: 'COMPLETED' | 'FAILED' | 'STOPPED'): string {
  const run = snapshot.activeRun
  if (!run) return 'Creation steps'
  if (run.status === 'STOPPED' || run.status === 'CANCELLED') return 'Stopped'
  if (run.status === 'FAILED') return 'Not completed'
  if (['COMPLETED', 'SUCCEEDED'].includes(run.status)) return 'Processing ended'
  if (run.status === 'WAITING_INPUT') return 'Waiting for your answer'
  if (run.status === 'WAITING_APPROVAL') {
    if (assistantConversationPreparingAutomatically(run)) return 'Preparing'
    if (run.nextAction === 'REPLANNING_REQUIRED') return 'Plan needs adjusting'
    if (run.nextAction === 'CONTINUE_AGENT_REQUIRED') {
      return assistantConversationLatestStepFailed(snapshot) ? 'Step incomplete' : 'Waiting to continue'
    }
    return snapshot.approval?.status === 'QUOTED' ? 'Waiting to confirm generation' : 'Waiting to continue'
  }
  if (run.status === 'PAUSED') return assistantConversationContextBlocked(snapshot) ? 'Analysis paused; references need update'
    : assistantConversationOperationFailed(snapshot) ? 'Step failed, paused' : 'Paused'
  if (run.status === 'PAUSING') return 'Pausing'
  if (run.status === 'RECONCILING') return assistantConversationReconciliationLabel(
    [...snapshot.steps].reverse().find(step => assistantConversationReconciling(step.status, step.providerAcceptanceState)))
  if (run.status === 'STOPPING' || run.stopRequested) return 'Stopping'
  const analysis = assistantConversationActiveAnalysis(snapshot)
  if (assistantConversationReconciling(analysis?.status, analysis?.providerAcceptanceState)) return assistantConversationReconciliationLabel(analysis)
  const task = assistantConversationAnalysisTask(snapshot, analysis)
  if (task?.status === 'QUEUED') return 'Waiting to analyze'
  if (task && assistantConversationTerminal(task.status)) return ['SUCCEEDED', 'COMPLETED'].includes(task.status) ? 'Organizing analysis' : 'Syncing results'
  if (analysisStreamStatus === 'FAILED') return 'Analysis incomplete'
  if (analysisStreamStatus === 'STOPPED') return 'Analysis stopped'
  if (analysisStreamStatus === 'COMPLETED') return 'Organizing analysis'
  if (analysis && !thinkingLive) return !analysis.mediaTaskId ? 'Preparing analysis' : hasReasoning ? 'Thinking ended' : 'Analyzing request'
  return thinkingLive ? 'Thinking' : hasReasoning ? 'Thinking ended' : snapshot.steps.length ? 'Creation steps' : 'Preparing'
}

/** A persisted step can remain READY while a run is paused or ended. Its unfinished state
 * is not evidence of a live model call; accepted tasks retain their own authoritative state. */
export function assistantConversationStepDisplay(step: AssistantRunStep, tasks: AssistantTask[], run?: AssistantSessionSnapshot['activeRun']): { label: string; state: 'active' | 'waiting' | 'complete' | 'failed'; spinning: boolean } {
  const title = assistantConversationStepTitle(step, tasks)
  const task = step.mediaTaskId ? tasks.find(item => item.taskId === step.mediaTaskId && item.stepId === step.stepId) : undefined
  const failed = ['FAILED', 'FAILED_PRETASK'].includes(step.status) || !!task && ['FAILED', 'FAILED_PRETASK'].includes(task.status)
  if (failed) return { label: task && ['FAILED', 'FAILED_PRETASK'].includes(task.status) && !['FAILED', 'FAILED_PRETASK'].includes(step.status) ? assistantConversationTaskTitle(task, [step]) + ' · ' + assistantExecutionStatus(task.status) : title, state: 'failed', spinning: false }
  if (assistantConversationTerminal(step.status) || step.status === 'DECISION_READY') return { label: title, state: 'complete', spinning: false }
  if (assistantConversationReconciling(step.status, step.providerAcceptanceState)) return { label: assistantConversationReconciliationLabel(step), state: 'waiting', spinning: false }
  const held = !run || assistantConversationTerminal(run.status) || ['PAUSED', 'WAITING_INPUT', 'WAITING_APPROVAL', 'STOPPING', 'PAUSING', 'RECONCILING'].includes(run.status) || run.stopRequested
  if (held) {
    const label = task && assistantConversationTerminal(task.status) ? 'Result returned, awaiting sync' : task ? 'Accepted, awaiting result' : ['ASSISTANT_CONTEXT_STALE', 'ASSISTANT_SCOPE_DENIED'].includes(step.errorCode || '') ? 'Analysis paused; references need update' : run && assistantConversationTerminal(run.status) ? 'Step not run' : run?.status === 'WAITING_INPUT' ? 'Continues after your answer' : run?.status === 'WAITING_APPROVAL' ? 'Waiting for confirmation' : 'Step paused'
    return { label, state: 'waiting', spinning: false }
  }
  if (task && assistantConversationTerminal(task.status)) return { label: title, state: 'waiting', spinning: false }
  return { label: title, state: task?.status === 'QUEUED' ? 'waiting' : 'active', spinning: task?.status !== 'QUEUED' }
}

/** Describe the actual current operation, without turning provider reasoning into activity copy. */
export function assistantConversationActivity(snapshot: AssistantSessionSnapshot): { step?: AssistantRunStep; label: string; spinning: boolean } {
  const run = snapshot.activeRun
  const step = [...snapshot.steps].reverse().find(item => !assistantConversationTerminal(item.status) && item.status !== 'DECISION_READY')
  if (assistantConversationPreparingAutomatically(run) && !run?.stopRequested)
    return { label: 'Preparing', spinning: true }
  if (!run || assistantConversationTerminal(run.status) || ['WAITING_INPUT', 'WAITING_APPROVAL', 'PAUSED', 'PAUSING', 'STOPPING', 'RECONCILING'].includes(run.status) || run.stopRequested) {
    return { step, label: assistantConversationRunStage(snapshot, false, false), spinning: false }
  }
  if (!step) return { label: snapshot.steps.length ? 'Moving to next step' : 'Preparing your request', spinning: true }
  const display = assistantConversationStepDisplay(step, snapshot.tasks, run)
  if ((step.stepKind !== 'MAIN_AGENT' && step.operationKind !== 'ASSISTANT_DECISION') || !display.spinning) return { step, label: display.label, spinning: display.spinning }
  const preceding = snapshot.steps.slice(0, snapshot.steps.indexOf(step)).reverse().find(item => ['SUCCEEDED', 'COMPLETED', 'DECISION_READY'].includes(item.status) && item.stepKind !== 'MAIN_AGENT' && item.operationKind !== 'ASSISTANT_DECISION')
  if (preceding?.stepKind === 'SKILL' || preceding?.operationKind === 'ASSISTANT_SKILL') return { step, label: 'Checking creation results', spinning: true }
  const createdKind = assistantConversationNodeCreationKind(preceding?.toolCode)
  if (createdKind) return { step, label: `Checking ${mediaLabels[createdKind.toUpperCase()]} node`, spinning: true }
  if (preceding) return { step, label: 'Checking execution result', spinning: true }
  return { step, label: step.mediaTaskId ? 'Organizing your request' : 'Preparing your request', spinning: true }
}

export function assistantMessageReferenceLabel(ref: Pick<AssistantMessageReference, 'label' | 'kind' | 'mediaKind'>): string {
  if (typeof ref.label === 'string' && ref.label.trim()) return ref.label.trim()
  const labels = { TEXT: 'Text asset', IMAGE: 'Image asset', VIDEO: 'Video asset', AUDIO: 'Audio asset', DOCUMENT: 'Reference document', OTHER: 'Reference assets' }
  return ref.mediaKind ? labels[ref.mediaKind] : ref.kind === 'DOCUMENT' ? 'Reference document' : ref.kind === 'SCRIPT' ? 'Script text' : 'Reference assets'
}

/** Historical thumbnails are authorized server projections, never blob/local URLs or executable schemes. */
export function assistantReferencePreviewUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || /[\u0000-\u0020\\]/.test(value) || !/^(https?:\/\/|\/(?!\/))/.test(value)) return undefined
  try {
    const url = new URL(value, 'https://assistant.invalid')
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? value : undefined
  } catch { return undefined }
}

/** An immutable producing run is the batch boundary. Older records without it stay separate. */
export function assistantConversationArtifactGroups(artifacts: AssistantArtifact[]): AssistantArtifact[][] {
  const groups: AssistantArtifact[][] = [], media = new Map<string, AssistantArtifact[]>()
  for (const artifact of artifacts) {
    if (!assistantArtifactIsDeliverable(artifact)) continue
    if (!artifact.producerRunId || !['IMAGE', 'VIDEO'].includes(artifact.type)) { groups.push([artifact]); continue }
    const key = artifact.producerRunId + ':' + artifact.type
    const group = media.get(key)
    if (group) group.push(artifact)
    else { const next = [artifact]; media.set(key, next); groups.push(next) }
  }
  return groups
}

/** Only server-persisted answers are summarized; an unsubmitted local draft is never described as answered. */
export function assistantQuestionSummary(input: AssistantInputRequest): { question: string; answer: string }[] {
  if (!['SUBMITTED', 'CONSUMED'].includes(input.status)) return []
  return input.questions.map((question) => {
    const draft = input.drafts.find((item) => item.questionId === question.id)
    const choices = question.options?.filter((option) => draft?.selectedOptionIds.includes(option.id)).map((option) => option.label) || []
    const answer = [...choices, draft?.freeText.trim()].filter(Boolean).join('；')
    return { question: question.title, answer: answer || 'Not filled' }
  })
}

/** Persisted completion time places the compact answer before the subsequent reply; old records keep their run tail. */
export function assistantQuestionSummaryAnchor(input: AssistantInputRequest, messages: AssistantMessage[]): { beforeMessageId?: string; afterMessageId?: string } {
  const ownMessages = messages.filter((message) => message.runId === input.runId)
  const completedAt = Date.parse(input.completedAt || '')
  if (Number.isFinite(completedAt)) {
    const following = ownMessages.find((message) => {
      const createdAt = Date.parse(message.createdAt || '')
      return Number.isFinite(createdAt) && (createdAt > completedAt || createdAt === completedAt && message.role === 'assistant')
    })
    if (following) return { beforeMessageId: following.id }
  }
  return { afterMessageId: ownMessages.at(-1)?.id }
}

/** Immutable archive identity and creation time keep historical outputs beside their actual producing conversation. */
export function assistantConversationArtifactAnchor(artifact: AssistantArtifact, messages: AssistantMessage[]): { beforeMessageId?: string; afterMessageId?: string } {
  if (!artifact.producerRunId) return {}
  const ownMessages = messages.filter((message) => message.runId === artifact.producerRunId)
  const createdAt = Date.parse(artifact.createdAt || '')
  if (Number.isFinite(createdAt)) {
    const following = ownMessages.find((message) => {
      const messageTime = Date.parse(message.createdAt || '')
      return Number.isFinite(messageTime) && messageTime >= createdAt && message.role === 'assistant'
    })
    if (following) return { beforeMessageId: following.id }
  }
  return { afterMessageId: ownMessages.at(-1)?.id }
}

export function assistantConversationCharge(value: string): string | null {
  if (assistantBudgetUnits(value) === null) return null
  return value.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '')
}

const mediaLabels: Record<string, string> = { IMAGE: 'Image', VIDEO: 'Video', AUDIO: 'Audio', MUSIC: 'Music', TEXT: 'Text' }
export function assistantApprovalContentLabel(approval: AssistantOperationApproval): string {
  const type = approval.mediaTypes.find((item) => mediaLabels[item])
  return type ? mediaLabels[type] : approval.operationKind === 'ASSISTANT_SKILL' ? 'Creative content' : 'Content'
}

/** Prompt navigation uses the proven creation receipt for the exact quoted target, never an input object guessed from a title. */
export function assistantApprovalPromptEffect(snapshot: AssistantSessionSnapshot, approval: AssistantOperationApproval): AssistantTargetEffect | undefined {
  const refs = approval.targetRefs.filter((ref) => ref.kind === 'FREE_CANVAS' && typeof ref.objectId === 'string' && typeof ref.workspaceId === 'string')
  return snapshot.steps.flatMap((step) => step.effects).find((effect) => {
    const ref = effect.resultTargetRef
    return effect.effectKind === 'CREATED' && canLocateAssistantEffect(effect) && ref?.kind === 'FREE_CANVAS'
      && refs.some((target) => target.objectId === ref.objectId && target.workspaceId === ref.workspaceId
        && (typeof target.projectId !== 'string' || target.projectId === ref.projectId))
  })
}

/** Recognize only supported creation tools, including their structured-settings variants. */
export function assistantConversationNodeCreationKind(toolCode?: string): string | undefined {
  return /^canvas\.node\.create_(text|image|video|audio|music)$/.exec(toolCode || '')?.[1]
    || /^canvas\.node\.create_(image|video)_with_settings$/.exec(toolCode || '')?.[1]
}

export function assistantConversationStepTitle(step: AssistantRunStep, tasks: AssistantTask[] = []): string {
  const nodeKind = assistantConversationNodeCreationKind(step.toolCode)
  if (nodeKind) return `${mediaLabels[nodeKind.toUpperCase()]} node ${['SUCCEEDED', 'COMPLETED'].includes(step.status) ? 'Created' : assistantConversationTerminal(step.status) ? assistantExecutionStatus(step.status) : 'Creating'}`
  if (step.stepKind === 'MAIN_AGENT' || step.operationKind === 'ASSISTANT_DECISION') {
    if (['SUCCEEDED', 'COMPLETED', 'DECISION_READY'].includes(step.status)) return 'Reply prepared'
    if (assistantConversationTerminal(step.status)) return 'Assistant · ' + assistantExecutionStatus(step.status)
    if (assistantConversationReconciling(step.status, step.providerAcceptanceState)) return assistantConversationReconciliationLabel(step)
    const task = step.mediaTaskId ? tasks.find(item => item.taskId === step.mediaTaskId && item.stepId === step.stepId) : undefined
    if (task?.status === 'QUEUED') return 'Reply queued'
    if (task && assistantConversationTerminal(task.status)) return ['SUCCEEDED', 'COMPLETED'].includes(task.status) ? 'Preparing reply' : 'Assistant · ' + assistantExecutionStatus(task.status)
    return 'Preparing reply'
  }
  if (step.stepKind === 'SKILL' || step.operationKind === 'ASSISTANT_SKILL') return `${assistantConversationTerminal(step.status) ? 'Method' : 'Applying method'}${assistantConversationTerminal(step.status) ? ' · ' + assistantExecutionStatus(step.status) : ''}`
  const read = ({ 'aid.skill.read-resource': 'Method', 'aid.agent.read-resource': 'Assistant guide', 'canvas.node.read': 'Canvas content', 'canvas.project.read': 'Project content', 'aid.model.query': 'Available models' } as Record<string, string>)[step.toolCode || '']
  if (read) return ['SUCCEEDED', 'COMPLETED'].includes(step.status) ? `Read ${read}` : assistantConversationTerminal(step.status) ? `Read ${read} · ${assistantExecutionStatus(step.status)}` : `Reading ${read}`
  const action = ({ 'canvas.node.read': 'Reading canvas', 'canvas.node.patch': 'Updating canvas', 'canvas.artifact.candidates': 'Viewing assets', 'canvas.artifact.adopt': 'Placing content on canvas',
    'canvas.media.generate_image': 'Generate image', 'canvas.media.generate_image_with_parameters': 'Generate image', 'canvas.media.generate_video': 'Generate video', 'canvas.media.generate_audio': 'Generating speech', 'canvas.media.generate_music': 'Generating music', 'creative.text.submit': 'Generating text',
    'aid.previz.source-inspect': 'Querying project directory', 'aid.previz.source-read': 'Reading project source',
    'aid.previz.source-write': 'Saving project source', 'aid.previz.source-edit': 'Editing project source',
    'aid.previz.source-read-page': 'Paging project source', 'aid.previz.source-list': 'Listing project directory',
    'aid.previz.source-glob': 'Finding project files', 'aid.previz.source-grep': 'Searching project source',
    'aid.previz.progress-list': 'Organizing build progress', 'aid.previz.preview': 'Previewing 3D scene',
    'aid.previz.render-preview': 'Generating and saving scene preview', 'aid.previz.build': 'Building 3D scene' } as Record<string, string>)[step.toolCode || '']
  if (action) return action + ' · ' + assistantExecutionStatus(step.status)
  return assistantOperationTitle(step.operationKind) + ' · ' + assistantExecutionStatus(step.status)
}

export function assistantConversationTaskTitle(task: AssistantTask, steps: AssistantRunStep[]): string {
  const step = steps.find((item) => item.stepId === task.stepId && item.mediaTaskId === task.taskId)
  if (step?.stepKind === 'MAIN_AGENT' || step?.operationKind === 'ASSISTANT_DECISION') return 'Assistant analysis'
  return (mediaLabels[task.mediaType || ''] || 'Content') + 'Generate'
}

/** An unknown submission is scoped to its exact task and never overrides a terminal result. */
export function assistantConversationTaskReconciling(task: AssistantTask, steps: AssistantRunStep[] = []): boolean {
  if (assistantConversationTerminal(task.status)) return false
  const step = steps.find(item => item.stepId === task.stepId && item.mediaTaskId === task.taskId)
  return assistantConversationReconciling(task.status) || Boolean(step && assistantConversationReconciling(step.status, step.providerAcceptanceState))
}

/** A percentage is meaningful only while the matching submission state is known. */
export function assistantConversationProgress(task: AssistantTask, steps: AssistantRunStep[] = []): number | null {
  if (assistantConversationTaskReconciling(task, steps)) return null
  return typeof task.progress === 'number' && Number.isFinite(task.progress) && task.progress >= 0 && task.progress <= 100 ? task.progress : null
}

export function assistantConversationStage(stage?: string, eventType?: string): string | null {
  const labels: Record<string, string> = {
    PLANNING: 'Organizing creative plan', ANALYZING: 'Analyzing request', THINKING: 'Thinking',
    PREPARING: 'Preparing content', PROMPT_PROCESSING: 'Refining prompt', QUEUED: 'Queued for generation',
    GENERATING: 'Generating content', PROCESSING: 'Generating content', UPLOADING: 'Saving result',
    SAVING: 'Saving content', COMPLETED: 'Step done', SUCCEEDED: 'Step done',
    MAIN_AGENT_STARTED: 'Analyzing request', MAIN_AGENT_COMPLETED: 'Analysis done',
    SKILL_STARTED: 'Applying method', SKILL_COMPLETED: 'Method done',
    TOOL_STARTED: 'Working on canvas', TOOL_COMPLETED: 'Canvas updated',
    INPUT_CREATED: 'A question needs your input', INPUT_SUBMITTED: 'Answer received',
    TASK_QUEUED: 'Generation queued', TASK_STARTED: 'Generating content', TASK_COMPLETED: 'Result ready'
  }
  if (stage && labels[stage]) return labels[stage]
  if (eventType && labels[eventType]) return labels[eventType]
  return null
}

export function assistantConversationTaskStatus(task: AssistantTask, steps: AssistantRunStep[] = []): string {
  if (['SUCCEEDED', 'COMPLETED'].includes(task.status)) return 'Generated'
  if (['FAILED', 'FAILED_PRETASK'].includes(task.status)) return 'Generation failed'
  if (['CANCELLED', 'CANCELLED_PRETASK'].includes(task.status)) return 'Canceled'
  if (task.status === 'STOPPED') return 'Stopped'
  if (assistantConversationTaskReconciling(task, steps)) return 'Submission result pending check'
  return assistantConversationStage(task.stage) || assistantTaskPhase(task) || (['PENDING', 'QUEUED'].includes(task.status) ? 'Queued' : assistantExecutionStatus(task.status))
}
