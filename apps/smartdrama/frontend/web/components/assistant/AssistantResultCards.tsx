'use client'

import { assistantTaskPhase } from '~/utils/assistant/assistantTaskPhase'

import { AssistantTaskEta } from './AssistantTaskEta'
import type { AssistantBudget, AssistantRunStep, AssistantTask } from '~/types/assistant-api'
import type { AssistantSessionStore } from '~/utils/assistant/assistantSessionStore'
import { assistantExecutionStatus } from '~/utils/assistant/assistantExecution'

export function AssistantBudgetCard({ budget }: { budget: AssistantBudget }) {
  return <section className="assistant-card assistant-card-compact rounded-lg border border-[var(--studio-ui-border,rgba(255,255,255,0.15))] p-3 text-xs leading-6" aria-label="Cost of this run">
    <div>Total cap: {budget.cap} {budget.unit}</div>
    <div>Settled: {budget.settledAmount} · pending holds: {budget.reservedAmount}</div>
    <div>Status: {budget.status}</div>
  </section>
}

export function AssistantTaskCard({ task, step }: { task: AssistantTask; step?: AssistantRunStep; store: AssistantSessionStore; busy: boolean }) {
  const decision = Boolean(step && step.stepId === task.stepId && step.mediaTaskId === task.taskId
    && (step.stepKind === 'MAIN_AGENT' || step.operationKind === 'ASSISTANT_DECISION'))
  const mediaLabels: Record<string, string> = { TEXT: 'Text calls', IMAGE: 'Image generation', VIDEO: 'Video generation', AUDIO: 'Audio generation', MUSIC: 'Music generation' }
  const billingLabels: Record<string, string> = { INIT: 'Not settled', PENDING: 'Pending', RESERVED: 'Reserved ', FROZEN: 'Frozen', PRE_CHARGED: 'Pre-charged', SETTLING: 'Settling', REFUNDING: 'Refunding', SUCCESS: 'Settled', SETTLED: 'Settled', CHARGED: 'Charged', REFUNDED: 'Refunded', RELEASED: 'Hold released', FREE: 'No charge', FAILED: 'Fee pending verification' }
  return <section className="assistant-card assistant-card-compact flex flex-col gap-2 rounded-xl border border-[var(--studio-ui-border,rgba(255,255,255,0.15))] p-3" aria-label="Generation progress">
    <strong className="text-sm">{decision ? 'Assistant analysis and decisions' : mediaLabels[task.mediaType || ''] || 'Generation tasks'}</strong>
    <span className="text-xs">{assistantTaskPhase(task) || assistantExecutionStatus(task.status)}{task.progressSource === 'LOCAL_QUEUE' && ['PENDING', 'QUEUED'].includes(task.status) ? ' · local queue' : task.progressSource === 'PROVIDER' && !['SUCCEEDED', 'FAILED', 'CANCELLED'].includes(task.status) ? ' · processing by generation service' : ''}</span>
    <AssistantTaskEta task={task} />
    {decision && task.status === 'SUCCEEDED' ? <p className="text-xs">This model call returned; the round continues with later steps.</p> : null}
    {task.modelCode ? <span className="text-xs">Model: {task.modelCode}</span> : null}
    {task.billingStatus ? <span className="text-xs">Fee: {billingLabels[task.billingStatus] || 'Pending verification'}</span> : null}
    {!['SUCCEEDED', 'FAILED', 'CANCELLED'].includes(task.status) && !task.allowedActions?.length ? <p className="text-xs">This task cannot be stopped. Pausing or stopping later steps does not undo accepted tasks or fees.</p> : null}
  </section>
}
