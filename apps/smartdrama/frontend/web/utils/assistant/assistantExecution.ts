import type { AssistantOperationApproval, AssistantSessionSnapshot } from '~/types/assistant-api'
import type { AssistantRunBudgetPolicy } from '~/types/assistant-budget'
import { assistantBudgetUnits } from './assistantBudget'

const statuses: Record<string, string> = { PROPOSED: 'To confirm', APPROVED: 'Confirmed', SUPERSEDED: 'Replaced by new plan', REVOKED: 'Withdrawn', PREPARING: 'Preparing', AWAITING_APPROVAL: 'Waiting for confirmation', WAITING_APPROVAL: 'Waiting for confirmation', PAUSING: 'Pausing', STOPPING: 'Stopping', PROCESSING: 'Processing', RETRY_WAIT: 'Waiting to retry', READY: 'Waiting to run', SUBMITTING: 'Submitting', INFLIGHT: 'Accepted', RUNNING: 'Running', RECONCILING: 'Verifying result', DECISION_READY: 'Decision ready', SUCCEEDED: 'Done', COMPLETED: 'Done', FAILED: 'Execution failed', FAILED_PRETASK: 'Preparation failed (not generated)', CANCELLED_PRETASK: 'Canceled (not submitted)', CANCELLED: 'Canceled', PAUSED: 'Paused', STOPPED: 'Stopped', WAITING_TASK: 'Waiting for generation task', WAITING_SKILL: 'Waiting for method', QUOTED: 'Waiting for confirmation', ACCEPTED: 'Authorized', INVALIDATED: 'Expired', PENDING: 'Waiting', QUEUED: 'Queued' }
export function assistantExecutionStatus(status: string): string { return statuses[status] || 'Status pending' }
/** 旧步骤字段可能包含节点目标引用；产物提示只统计 Runtime Artifact 引用。 */
export function assistantSavedArtifactCount(refs: readonly string[]): number {
  return new Set(refs.filter((ref) => /^artifact:.+:[1-9][0-9]*$/.test(ref))).size
}
export function assistantOperationTitle(operationKind?: string): string {
  return ({ ASSISTANT_ITERATION: 'Assistant analysis', ASSISTANT_DECISION: 'Assistant analysis and decisions', MAIN_AGENT: 'Assistant analysis and decisions', ASSISTANT_TOOL: 'Tool action', ASSISTANT_SKILL: 'Method', TOOL: 'Tool action', TOOL_EXECUTE: 'Tool action', SKILL: 'Method', SKILL_INVOKE: 'Method', TEXT_GENERATION: 'Generating text', TEXT_GENERATE: 'Generating text', IMAGE_GENERATE: 'Generate image', VIDEO_GENERATE: 'Generate video', AUDIO_GENERATE: 'Generate audio', MUSIC_GENERATE: 'Generating music', ARTIFACT_ADOPT: 'Adopt artifact' } as Record<string, string>)[operationKind || ''] || 'Plan action'
}
/** Budget, model and capability scope. A local quote deadline is not part of this check. */
export function assistantOperationWithinApprovedScope(approval: AssistantOperationApproval, budget: AssistantRunBudgetPolicy | null, now: number): boolean {
  const charge = assistantBudgetUnits(approval.maxCharge), remaining = budget ? assistantBudgetUnits(budget.remaining) : null, perCall = budget ? assistantBudgetUnits(budget.perCallMaxCharge) : null
  return approval.hardUpperBoundAvailable && assistantBudgetUnits(approval.quotedUpperBound) === charge
    && !!budget && budget.status === 'ACTIVE' && budget.scopeState === 'CURRENT'
    && budget.currencyUnit === 'BALANCE' && budget.precisionScale === 4 && approval.currencyUnit === 'BALANCE'
    && Date.parse(budget.expiresAt) > now
    && charge !== null && remaining !== null && perCall !== null && charge <= remaining && charge <= perCall
    && (!approval.modelCode || budget.allowedModelCodes.includes(approval.modelCode))
    && (!approval.toolCode || budget.allowedToolCodes.includes(approval.toolCode))
    && (approval.capabilityCodes || []).every((code) => budget.allowedCapabilityCodes.includes(code))
    && (approval.mediaTypes || []).every((type) => budget.allowedMediaTypes.includes(type))
    && budget.usedOperations < budget.maxOperations
}
export function assistantOperationBudgetAvailable(approval: AssistantOperationApproval, budget: AssistantRunBudgetPolicy | null, now: number): boolean {
  return assistantOperationWithinApprovedScope(approval, budget, now)
    && !!approval.expiresAt && Date.parse(approval.expiresAt) > now
}

export function assistantOperationNeedsMediaConfirmation(snapshot: AssistantSessionSnapshot): boolean {
  return snapshot.activeRun?.automaticTextExecution === true
    && snapshot.activeRun.executionPreference !== 'AUTO'
    && (snapshot.approval?.mediaTypes || []).some(type => type === 'IMAGE' || type === 'VIDEO')
}

/** Public projection guard only; the server still proves the complete task/funding graph. */
export function assistantOperationStepPending(snapshot: AssistantSessionSnapshot): boolean {
  const run = snapshot.activeRun, a = snapshot.approval, plan = snapshot.plan
  if (!run || run.status !== 'WAITING_APPROVAL' || run.stopRequested || run.nextAction !== 'CONFIRM_OPERATION_APPROVAL'
    || snapshot.inputRequest?.status === 'SUSPENDED' || !a || a.scopeKind !== 'PLAN_EXECUTION'
    || typeof a.stepId !== 'string' || !/^[1-9]\d{0,18}$/.test(a.stepId)
    || !Number.isSafeInteger(a.approvalRevision) || a.approvalRevision < 0
    || !Number.isSafeInteger(a.planRevision) || a.planRevision < 0 || !plan || plan.status !== 'APPROVED' || plan.replanRequired
    || plan.revision !== a.planRevision) return false
  const steps = snapshot.steps.filter(step => step.stepId === a.stepId)
  if (steps.length !== 1) return false
  const step = steps[0]
  return step.approvalId === a.approvalId && step.planRevision === a.planRevision
    && step.status === 'AWAITING_APPROVAL' && step.providerAcceptanceState === 'NOT_SUBMITTED'
    && !step.mediaTaskId && !(step.outputArtifactRefs || []).length
}
export function assistantOperationConfirmationAvailable(snapshot: AssistantSessionSnapshot): boolean {
  return assistantOperationStepPending(snapshot) && snapshot.approval?.status === 'QUOTED'
    && snapshot.approval.allowedActions.includes('CONFIRM_APPROVAL')
}
