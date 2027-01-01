'use client'

import { assistantOperationQuoteAvailable } from '~/utils/assistant/assistantOperationQuote'
import { Button } from 'antd'
import type { ReactNode } from 'react'
import { AssistantConfirmationSection } from './AssistantConfirmationSection'
import type { AssistantCapabilities, AssistantSessionSnapshot } from '~/types/assistant-api'
import type { AssistantRunBudgetPolicy } from '~/types/assistant-budget'
import type { AssistantSessionStore } from '~/utils/assistant/assistantSessionStore'
import { assistantExecutionStatus, assistantOperationNeedsMediaConfirmation, assistantOperationTitle, assistantOperationWithinApprovedScope } from '~/utils/assistant/assistantExecution'
import { assistantArtifactLabel } from '~/utils/assistant/assistantArtifacts'
import type { AssistantEffectHandler } from '~/types/assistant-effects'
import { assistantApprovalContentLabel, assistantApprovalPromptEffect, assistantConversationCharge } from '~/utils/assistant/assistantConversationPresentation'
import { assistantBudgetUnits } from '~/utils/assistant/assistantBudget'
import { useAssistantExecution } from '~/hooks/assistant/useAssistantExecution'
import { assistantBudgetRecoveryHeld } from '~/utils/assistant/assistantBudgetRecovery'
import { StudioCanvasTooltip } from '~/components/studio/canvas/StudioCanvasTooltip'
import { AssistantPromptAction } from './AssistantConversationTimeline'

/** 计划批准与单项操作批准使用两个正式命令，均只回传绑定版本。 */
export function AssistantExecutionPanel({ snapshot, capabilities, budget, clock, store, disabled, preparing = false, conversational = false, onLocateTarget, presentation, recoveryNotice }: { snapshot: AssistantSessionSnapshot; capabilities: AssistantCapabilities; budget: AssistantRunBudgetPolicy | null; clock: number; store: AssistantSessionStore; disabled: boolean; preparing?: boolean; conversational?: boolean; presentation?: 'canvas'; onLocateTarget?: AssistantEffectHandler; recoveryNotice?: string | null }) {
  const { run, plan, approval, confirmPlan, canApprove, approve, confirming, planAccepted, operationAccepted } = useAssistantExecution({ snapshot, capabilities, budget, clock, store, disabled, conversational, presentation })
  if (!run) return null
  const blockedDependencyCount = conversational
    ? (plan?.steps.filter(step => step.inputResolutionErrorCode === 'PLAN_DEPENDENCY_FAILED').length ?? 0)
    : 0
  const withRecovery = (content: ReactNode) => <>
    {recoveryNotice ? <p className="assistant-inline-status" role="status">{recoveryNotice}</p> : null}
    {blockedDependencyCount > 0 ? <p className="assistant-inline-error" role="status">A prerequisite task failed; {blockedDependencyCount}  dependent steps were not submitted.</p> : null}
    {content}
  </>
  if ((budget?.mode || run.executionPreference) === 'AUTO'
    && run.nextAction === 'PLAN_EXECUTION_APPROVAL_REQUIRED' && !run.stopRequested)
    return withRecovery(<p className="assistant-inline-status" role="status">Auto mode: the plan is validated and continued without confirmation.</p>)
  const referenceChallenge = store.operationReferenceChallenge(snapshot)
  const referenceActive = !!referenceChallenge && Date.parse(referenceChallenge.expiresAt) > clock
  const referenceSummary = referenceChallenge ? <div role="status" aria-label="Check current assets"><p>The original assets lack a verifiable version record. Check the server's current assets and requote; this does not submit generation.</p><ul>{referenceChallenge.resources.map(resource => <li key={resource.resourceId} className="break-all">Assets {resource.resourceId} · {resource.mediaType} · version ID {resource.identityHash}</li>)}</ul>{!referenceActive ? <p>Asset check info expired; fetch it again before checking.</p> : null}</div> : null
  const quoteLabel = referenceChallenge ? referenceActive ? 'Check current assets and requote' : 'Fetch asset check again' : 'Requote'
  const quoteReceipt = store.operationQuoteReceipt(snapshot)
  const quoteSynchronizing = store.operationQuoteSynchronizing(snapshot)
  const confirmOffered = !!approval && approval.status === 'QUOTED' && approval.allowedActions.includes('CONFIRM_APPROVAL')
  const quoteExpired = !!approval?.expiresAt && Number.isFinite(Date.parse(approval.expiresAt)) && Date.parse(approval.expiresAt) <= clock && clock > 0
  const operationQuoteNeeded = !confirmOffered && (!!referenceChallenge || quoteExpired || approval?.status === 'INVALIDATED')
  const sessionState = store.getSnapshot()
  const quoteScopeRejected = sessionState.lastRejectedCommand?.action === 'operationQuote'
    && sessionState.lastRejectedCommand.source === 'ACKNOWLEDGED_REJECTION'
    && sessionState.lastRejectedCommand.sessionId === snapshot.sessionId
    && (sessionState.lastRejectedCommand.errorCode === 'OPERATION_SCOPE_INVALID' || /批准范围|审批范围|approv(al|ed) scope/i.test(sessionState.error || ''))
  const outsideApprovedScope = !!approval && !!budget && !assistantOperationWithinApprovedScope(approval, budget, clock)
  const scopeBlocked = operationQuoteNeeded && !referenceChallenge && (quoteScopeRejected || outsideApprovedScope)
  const canRequote = !disabled && !operationAccepted && !quoteSynchronizing && capabilities.executionAvailable
    && assistantOperationQuoteAvailable(snapshot, budget, clock)
  if (quoteSynchronizing && quoteReceipt && !confirming) return withRecovery(<AssistantConfirmationSection presentation={presentation} label="Sync action quote" role="status" approvalId={quoteReceipt.result.approvalId} fallbackClassName="flex flex-col gap-2" actions={presentation === 'canvas' && disabled ? <StudioCanvasTooltip title="Verifying the original action; wait for sync before continuing"><Button disabled onClick={() => void store.refresh()}>Resync</Button></StudioCanvasTooltip> : <Button disabled={disabled} onClick={() => void store.refresh()}>Resync</Button>}>
    <p>Latest maximum fee for this action is  {quoteReceipt.result.quote.quotedUpperBound}  platform balance units. Valid until: {new Date(quoteReceipt.result.quote.expiresAt).toLocaleString()}.</p>
    <p>Syncing the updated quote; fee not confirmed and nothing submitted.</p>
  </AssistantConfirmationSection>)
  const requestOperationQuote = () => { if (canRequote) void store.requestOperationQuote(snapshot, referenceActive ? referenceChallenge!.referenceRevalidationToken : undefined) }

  const automaticOwner = store.hasAutomaticIntent(snapshot) && !store.getSnapshot().automaticNotice && !assistantBudgetRecoveryHeld(store, snapshot, budget)
  if (conversational) {
    if (operationAccepted) return withRecovery(<p className="assistant-inline-status" role="status">Action accepted, syncing status; do not confirm again.</p>)
    if (planAccepted && !approval) return withRecovery(<p className="assistant-inline-status" role="status">Plan accepted, syncing the latest status.</p>)
    if (plan?.replanRequired) return withRecovery(<p className={`assistant-inline-error${presentation === 'canvas' ? ' canvas-assistant-status-shimmer' : ''}`} role="status">Reorganizing the creative plan; finished content is kept.</p>)
    if (!capabilities.executionAvailable && (plan || approval)) return withRecovery(<p className="assistant-inline-error" role="status">{capabilities.executionUnavailableReason || 'The creative service is unavailable.'}</p>)
    if (plan && !approval && (budget?.mode || run.executionPreference) !== 'AUTO' && plan.allowedActions.includes('APPROVE_PLAN')) {
      const canConfirm = !planAccepted && !plan.replanRequired && run.status === 'WAITING_APPROVAL' && !run.stopRequested && capabilities.executionAvailable
        && plan.allowedActions.includes('APPROVE_PLAN') && /^[a-f0-9]{64}$/.test(plan.definitionDigest)
      const button = <Button type={presentation === 'canvas' ? 'primary' : 'default'} disabled={disabled || !canConfirm} onClick={confirmPlan}>Confirm execution plan</Button>
      return <AssistantConfirmationSection presentation={presentation} label="Confirm and continue plan" actions={presentation === 'canvas' && (disabled || !canConfirm) ? <StudioCanvasTooltip title="Verifying run state or the plan cannot be confirmed yet; sync before continuing">{button}</StudioCanvasTooltip> : button}>
        <p role="status">{recoveryNotice || 'View-only sync. After you confirm the plan it continues within the current fee scope; new calls may still incur fees.'}</p>
        {recoveryNotice ? <p>Uses the authorized fee scope; new calls may still incur fees.</p> : null}
      </AssistantConfirmationSection>
    }
    if (!approval || !['QUOTED', 'INVALIDATED'].includes(approval.status)) return withRecovery(null)
    const amount = assistantConversationCharge(approval.maxCharge)
    // Readiness is separate from authority: a pending budget read is not an execution rejection.
    if (!operationQuoteNeeded && automaticOwner && !assistantOperationNeedsMediaConfirmation(snapshot)
      && (assistantBudgetUnits(approval.maxCharge) === 0n || budget?.mode === 'AUTO' && !budget.automaticForbiddenOperationKinds.includes(approval.operationKind || ''))) return canApprove || presentation === 'canvas' && preparing ? null : <p className="assistant-inline-error" role="status">Generation cannot start now; recheck the current session.</p>
    const decline = <Button type="text" disabled={disabled || !run.allowedActions.includes('STOP')} onClick={() => void store.control('stop')}>Don't generate yet</Button>
    if (operationQuoteNeeded && scopeBlocked) {
      const sync = <Button type="primary" disabled={disabled} onClick={() => void store.refresh()}>Resync</Button>
      return withRecovery(<AssistantConfirmationSection presentation={presentation} label="Generation exceeds approved scope" title="Generation scope needs checking" role="alert" approvalId={approval.approvalId} actions={<>{sync}{presentation === 'canvas' ? decline : null}</>}>
          <div className="assistant-generation-confirmation-detail">
            <span>{quoteScopeRejected && sessionState.error ? sessionState.error : 'Already-generated fees cannot be requoted.'}</span>
            <span>Sync the latest status; chat and finished content are kept.</span>
            {amount !== null ? <span>Fees incurred <strong className="assistant-generation-confirmation-amount">{amount}</strong> Credits</span> : null}
          </div>
      </AssistantConfirmationSection>)
    }
    if (operationQuoteNeeded) {
      const button = <Button type="primary" disabled={!canRequote} onClick={requestOperationQuote}>{quoteLabel}</Button>
      return withRecovery(<AssistantConfirmationSection presentation={presentation} label="Update action fee" title={referenceChallenge ? 'Check current assets first' : 'Update this fee'} approvalId={approval.approvalId} actions={<>
        {presentation === 'canvas' && !canRequote ? <StudioCanvasTooltip title="Verify the original request and sync run and fee authorization first; no requote while stop or acceptance status is unclear">{button}</StudioCanvasTooltip> : button}
        {presentation === 'canvas' ? decline : null}
      </>}>
          <div className="assistant-generation-confirmation-detail">
            {amount !== null ? <span>Fees incurred <strong className="assistant-generation-confirmation-amount">{amount}</strong> Credits</span> : null}
            <span>Requoting only updates the fee; it does not submit generation.</span>
          </div>
          {referenceSummary}
      </AssistantConfirmationSection>)
    }
    const effect = assistantApprovalPromptEffect(snapshot, approval)
    const label = assistantApprovalContentLabel(approval)
    const title = approval.title && approval.title !== approval.toolCode && approval.title !== approval.skillCode
      ? approval.title : `${label} ready`
    return withRecovery(<AssistantConfirmationSection presentation={presentation} label="Confirm generation" title={['图片', 'Image'].includes(String(label)) ? 'Generate image' : ['视频', 'Video'].includes(String(label)) ? 'Generate video' : title}
      approvalId={approval.approvalId} modelCode={approval.modelCode} toolCode={approval.toolCode}
      detail={effect ? <AssistantPromptAction effect={effect} onLocateTarget={onLocateTarget} label="View prompt" /> : null}
      actions={<><Button type="primary" loading={confirming} disabled={disabled || !canApprove || confirming} onClick={approve}>Confirm generation</Button>{decline}</>}>
        <div className="assistant-decision__cost">{amount === null ? <span>Fee unavailable right now</span> : <><span>Fee cap for this run</span><span><strong>{amount}</strong> Credits</span></>}</div>
        {confirming ? <p role="status" className="canvas-assistant-status-shimmer">Syncing this fee and submitting…</p> : quoteReceipt ? <p role="status">Quote updated. Check the current fee, then confirm this action.</p> : null}
        {!canApprove && !confirming ? <p className={presentation === 'canvas' ? 'assistant-inline-status' : 'assistant-inline-error'} role="status">{presentation === 'canvas' ? 'This action cannot be confirmed yet; check the latest status and fee authorization.' : 'This confirmation expired or quota is insufficient; please recheck.'}</p> : null}
    </AssistantConfirmationSection>)
  }
  return <>
    {plan ? <section aria-label="Execution plan" className="flex flex-col gap-2">
      <strong className="text-sm">{plan.title || 'Execution plan'} · version  {plan.revision} · {assistantExecutionStatus(plan.status)}</strong>
      {plan.goal ? <p className="whitespace-pre-wrap text-sm leading-6">{plan.goal}</p> : null}
      {plan.replanRequired ? <p role="status" className="text-xs">A dependency of this plan failed verification and it must be replanned. The message, plan and finished steps are kept; verification is never skipped.</p> : null}
      {plan.assumptions.length ? <details><summary className="cursor-pointer text-xs">Plan prerequisites</summary><ul className="list-inside list-disc text-xs leading-6">{plan.assumptions.map((value, i) => <li key={i}>{value}</li>)}</ul></details> : null}
      {plan.deliverables.length ? <div className="text-xs"><span>Expected outputs</span><ul className="list-inside list-disc leading-6">{plan.deliverables.map((value, i) => <li key={i}>{value}</li>)}</ul></div> : null}
      <ol className="list-inside list-decimal space-y-2 text-xs leading-6">{plan.steps.map((step) => {
        const dependencyFailed = step.inputResolutionErrorCode === 'PLAN_DEPENDENCY_FAILED'
        return <li key={step.stableStepId}>
          {assistantOperationTitle(step.operationKind)}{step.bindingCode ? ' · ' + step.bindingCode : ''}
          {dependencyFailed ? <span className="block" role="status">A prerequisite task failed; this step was not submitted</span> : null}
          {!dependencyFailed && step.dependsOn.length ? <span className="block">Runs after step {step.dependsOn.map((id) => { const index = plan.steps.findIndex((item) => item.stableStepId === id); return index >= 0 ? index + 1 : 'Pending verification' }).join(', ')}  is done</span> : null}
          {(step.inputArtifactBindings || []).length ? <div className="rounded border border-white/10 p-2" aria-label="Approved dependency input">
            <strong>Approved to read outputs of these steps</strong>
            <ul className="list-inside list-disc">{step.inputArtifactBindings.map((binding, index) => {
              const sourceIndex = plan.steps.findIndex((item) => item.stableStepId === binding.sourceStableStepId)
              const source = sourceIndex >= 0 ? plan.steps[sourceIndex] : null
              return <li key={index} className="break-all">{source ? `Step ${sourceIndex + 1}${source.title ? ' "' + source.title + '"' : ''}` : 'Source step pending verification'} ({binding.sourceStableStepId}), "{binding.logicalArtifactId}" · {assistantArtifactLabel(binding.artifactType)}</li>
            })}</ul>
            {!dependencyFailed ? <p>{step.inputResolutionErrorCode ? 'This step\'s dependency cannot be verified and it must be replanned.' : step.inputsResolved === true ? 'The exact artifact version was verified by the server.' : 'Waiting for upstream artifacts to be archived; the server binds only the approved sources and types above.'}</p> : null}
          </div> : null}
          {(step.inputArtifactRefs || []).length ? <details><summary className="cursor-pointer">Existing artifact versions approved for reading</summary><ul>{step.inputArtifactRefs.map((ref) => <li key={ref} className="break-all">{ref}</li>)}</ul></details> : null}
          {step.inputsResolved === true && (step.resolvedInputArtifactRefs || []).length ? <details><summary className="cursor-pointer">Input versions actually bound</summary><ul>{step.resolvedInputArtifactRefs.map((ref) => <li key={ref} className="break-all">{ref}</li>)}</ul></details> : null}
          {step.maxAttempts && !dependencyFailed ? <span className="block">Up to {step.maxAttempts}  attempts, still within the run budget</span> : null}
        </li>
      })}</ol>
      {plan.completionCriteria.length ? <details><summary className="cursor-pointer text-xs">Completion criteria</summary><ul className="list-inside list-disc text-xs leading-6">{plan.completionCriteria.map((item) => <li key={item.criterionId}>{item.description}</li>)}</ul></details> : null}
      {plan.allowedActions.includes('APPROVE_PLAN') ? <><p className="text-xs">Confirm the steps and listed artifact inputs of this version; spending stays subject to run authorization and per-item approval.</p><Button type="primary" disabled={disabled || planAccepted || !!plan.replanRequired || run.status !== 'WAITING_APPROVAL' || !capabilities.executionAvailable || !/^[a-f0-9]{64}$/.test(plan.definitionDigest)} onClick={confirmPlan}>Confirm execution plan</Button></> : null}
    </section> : null}
    {approval ? <section aria-label="Action fee approval" data-assistant-operation-approval-id={approval.approvalId} data-assistant-operation-model-code={approval.modelCode} data-assistant-operation-tool-code={approval.toolCode} className="flex flex-col gap-2">
      <strong className="text-sm">{approval.status === 'ACCEPTED' ? 'This action is authorized' : 'Confirm this action'}</strong>
      <p className="text-sm">{assistantOperationTitle(approval.operationKind)}{approval.title ? ' · ' + approval.title : ''}</p>
      {approval.modelCode ? <p className="text-xs">Model: {approval.modelCode}</p> : null}
      {approval.toolCode || approval.skillCode ? <p className="text-xs">{approval.toolCode ? 'Tool: ' + approval.toolCode : 'Creative method: ' + approval.skillCode}</p> : null}
      <p className="text-sm">Maximum cost of this action <strong>{approval.maxCharge}</strong>  platform balance units; uses the approved total and does not raise the run cap.</p>
      {approval.expiresAt ? <p className="text-xs">Valid until: {new Date(approval.expiresAt).toLocaleString()}</p> : null}
      {approval.targetRefs.length ? <details><summary className="cursor-pointer text-xs">Target version bound to this action</summary><ul className="list-inside list-disc text-xs leading-6">{approval.targetRefs.map((ref, index) => <li key={index} className="break-all">{JSON.stringify(ref)}</li>)}</ul></details> : null}
      {operationAccepted ? <p role="status" className="text-xs">Action accepted, syncing status; do not confirm again.</p> : scopeBlocked ? <p role="status" className="text-xs">This generation exceeds the approved scope. Sync the latest status before continuing.</p> : operationQuoteNeeded && ['QUOTED', 'INVALIDATED'].includes(approval.status) ? <><p role="status" className="text-xs">The fee must be rechecked against the current authorization. Requoting only updates the fee and does not submit.</p>{referenceSummary}<Button disabled={!canRequote} onClick={requestOperationQuote}>{quoteLabel}</Button></> : approval.status === 'QUOTED' ? <><Button type="primary" disabled={disabled || !canApprove} onClick={approve}>Confirm the fee for this action</Button>{!canApprove ? <p role="status" className="text-xs">Quota, count, period, status or capability does not meet the authorization conditions; check the run authorization first.</p> : null}</> : <p role="status" className="text-xs">{assistantExecutionStatus(approval.status)}; completion and settlement follow the actual task result.</p>}
    </section> : null}
    {!capabilities.executionAvailable && (plan || approval) ? <p role="status" className="text-xs">{capabilities.executionUnavailableReason || 'Executing this plan is not supported yet.'}</p> : null}
  </>
}
