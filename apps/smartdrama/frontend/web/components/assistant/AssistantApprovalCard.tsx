'use client'

import { Button } from 'antd'
import type { ReactNode } from 'react'
import { StudioCanvasTooltip } from '~/components/studio/canvas/StudioCanvasTooltip'
import type { AssistantCapabilities, AssistantSessionSnapshot } from '~/types/assistant-api'
import type { AssistantSessionStore } from '~/utils/assistant/assistantSessionStore'
import { AssistantExecutionPanel } from './AssistantExecutionPanel'
import { AssistantConfirmationSection } from './AssistantConfirmationSection'
import { AssistantRunBudgetEditor } from './AssistantRunBudgetEditor'
import { assistantBudgetRenewalBlockReason, assistantComposerShowsBudgetRenewal } from '~/utils/assistant/assistantBudgetRecovery'
import { StudioCanvasAssistantBudget } from '~/components/studio/shell/StudioCanvasAssistantBudget'
import { useAssistantApprovalState } from '~/hooks/assistant/useAssistantApprovalState'
import type { AssistantEffectHandler } from '~/types/assistant-effects'

/** 总运行授权与单次调用审批均由服务端恢复，不随每次报价增加总额。 */
export function AssistantApprovalCard({ snapshot, capabilities, store, busy, executionPreference = 'MANUAL', onBudgetMode, conversational = false, onLocateTarget, presentation }: {
  snapshot: AssistantSessionSnapshot; capabilities: AssistantCapabilities; store: AssistantSessionStore; busy: boolean
  executionPreference?: 'MANUAL' | 'AUTO'
  onBudgetMode?: (value: 'MANUAL' | 'AUTO') => void
  conversational?: boolean
  presentation?: 'canvas'
  onLocateTarget?: AssistantEffectHandler
}) {
  const { projectionInvalid, contractStale, approval, budget, editingBudget, setEditingBudget, error, scopeStale, approvalReconciling, clock, loading, waiting, planning, showPlanning, invalidated, quote, expired, quoteValid, quoteAmount, budgetAvailable, confirmable, requestQuote, approve, continueHere, revise, approvalAccepted, recoveryHeld, renewalNotice, budgetExpired, budgetRevisable, disabled, setRefreshEpoch } = useAssistantApprovalState({ snapshot, capabilities, store, busy, executionPreference, onBudgetMode, conversational, blockStopped: conversational })
  const feeHint = (control: ReactNode, reason?: string) => presentation === 'canvas' && reason ? <StudioCanvasTooltip title={reason}>{control}</StudioCanvasTooltip> : control
  const feeBusyReason = disabled ? error || (approvalReconciling ? 'Verifying the accepted task; fees cannot be confirmed again until done' : 'Verifying fees or processing the last action; wait for sync before continuing') : undefined
  const feeEditReason = feeBusyReason || (!budgetRevisable ? assistantBudgetRenewalBlockReason(budget) : !budget?.availableRunBudgetScope ? 'Current fee scope not received yet; waiting for session sync' : undefined)
  const run = snapshot.activeRun
  const previzBudgetNeedsReview = snapshot.moduleCode === 'PREVIZ_3DBOX' && waiting && planning
    && quoteValid && !!budget && !budgetAvailable
  if (!run || (!waiting && !approval && !budget && !error && !snapshot.plan && !snapshot.steps?.length)) return null
  const budgetDecision = !!budget && !approvalAccepted && !store.operationApprovalAccepted(snapshot)
    && (editingBudget || previzBudgetNeedsReview || assistantComposerShowsBudgetRenewal(snapshot, budget, clock))
  const awaitingPlanningSnapshot = !!approval && approval.runId === run.runId && approval.runRevision > run.stateRevision
  const planningPreparationBlocked = !awaitingPlanningSnapshot && waiting && planning && !loading && !error && !scopeStale && !approvalReconciling
    && capabilities.planningAvailable && approval?.status === 'QUOTED'
    && (!quoteValid || !quote?.hardUpperBoundAvailable || approval.runRevision !== run.stateRevision || expired)
  const automaticNotice = store.getSnapshot().automaticNotice
  const executionOwnsRecovery = conversational && waiting && !planning
  const observerNotice = showPlanning && !store.hasAutomaticIntent(snapshot)
    ? store.hasQuoteOnlyIntent(snapshot)
      ? 'This only updates the quote. Check the current fee and confirm explicitly; a successful quote does not run anything.'
      : 'This page is view-only sync. Review the fee and confirm explicitly; restoring history does not run anything.'
    : null
  const recoveryNotice = automaticNotice || observerNotice
  const showContinueHere = showPlanning && !approvalAccepted && !budgetExpired && (!store.hasAutomaticIntent(snapshot) || automaticNotice)
    && (!approval || invalidated || expired || !budget && confirmable)
  const planningCardOwnsRecovery = showContinueHere
  const refreshApprovalAction = feeHint(<Button disabled={busy || loading || !!store.getSnapshot().pendingCommand} onClick={() => setRefreshEpoch(value => value + 1)}>Reload fee approval</Button>, busy || loading || !!store.getSnapshot().pendingCommand ? 'Processing or verifying the previous action, please wait' : undefined)
  const pageRecovery = <>
    {awaitingPlanningSnapshot && !approvalAccepted ? <p role="status">Syncing the run state for the current quote; confirm again shortly.</p> : null}
    {!executionOwnsRecovery && !planningCardOwnsRecovery && recoveryNotice ? <p className="assistant-inline-status" role="status">{recoveryNotice}</p> : null}
    {showContinueHere ? <AssistantConfirmationSection presentation={presentation} label="Continue here" actions={feeHint(<Button disabled={disabled || !capabilities.planningAvailable} onClick={() => void continueHere()}>Continue here</Button>, feeBusyReason || (!capabilities.planningAvailable ? 'The assistant cannot be called right now' : undefined))}>
      {planningCardOwnsRecovery && recoveryNotice ? <p role="status">{recoveryNotice}</p> : null}
      <p>Check the current fee before continuing; only new calls are charged, with the current execution mode and fee limits.{quote ? `Maximum cost of this call ${quote.quotedUpperBound}.` : ''}{!budget && confirmable && quote?.runBudgetScope?.conversationBudget ? `Total fee cap confirmed ${quote.runBudgetScope.conversationBudget.absoluteMaxCharge}, per-call cap ${quote.runBudgetScope.conversationBudget.perCallMaxCharge}, in ${executionPreference === 'AUTO' ? 'auto' : 'manual'} mode.` : ''}</p>
    </AssistantConfirmationSection> : null}
    {conversational && showPlanning && expired && !contractStale && !projectionInvalid && !approvalAccepted ? <AssistantConfirmationSection presentation={presentation} role="status" label="Quote needs update" actions={feeHint(<Button disabled={disabled || !capabilities.planningAvailable} onClick={() => void requestQuote()}>Requote</Button>, feeBusyReason || (!capabilities.planningAvailable ? 'Quotes are not available right now' : undefined))}><p>This quote has expired; chat and history are kept. Check the updated fee, then confirm to continue.</p></AssistantConfirmationSection> : null}
    {(contractStale || projectionInvalid) && !approvalAccepted ? <AssistantConfirmationSection presentation={presentation} role="alert" label="Original quote needs update" actions={<>{conversational ? feeHint(<Button disabled={disabled || !capabilities.planningAvailable} onClick={() => void requestQuote()}>Requote</Button>, feeBusyReason || (!capabilities.planningAvailable ? 'Quotes are not available right now' : undefined)) : null}{presentation === 'canvas' && projectionInvalid ? refreshApprovalAction : null}</>}><p>{contractStale ? 'Assistant input requirements changed; the original quote cannot continue.' : 'The quote information is incomplete or has changed.'}Please requote; chat and history are kept and messages are not resent.</p></AssistantConfirmationSection> : null}
    {projectionInvalid && approvalAccepted ? presentation === 'canvas'
      ? <AssistantConfirmationSection presentation={presentation} label="Verifying execution status" role="status" actions={refreshApprovalAction}><p>The original fee confirmation was accepted; an incomplete quote read will not re-approve or start a new call.</p></AssistantConfirmationSection>
      : <p role="status">The original fee confirmation was accepted and execution status is being verified; an incomplete quote read will not re-approve or start a new call.</p> : null}
    {projectionInvalid && presentation !== 'canvas' ? refreshApprovalAction : null}
  </>
  // Only the prerequisite is actionable while its draft is open. Updating it never approves generation.
  if (conversational && budgetDecision && budget) return <AssistantConfirmationSection presentation={presentation}
    label="Confirm this fee" title={budgetExpired ? 'Update this round\'s authorization' : 'Check this round\'s authorization'}
    actions={!editingBudget && budgetRevisable ? feeHint(<Button type="primary" disabled={disabled || !budget.availableRunBudgetScope} onClick={() => setEditingBudget(true)}>{budgetExpired ? 'Update fee confirmation' : 'Adjust authorization'}</Button>, feeEditReason) : null}>
    {snapshot.approval?.scopeKind === 'PLAN_EXECUTION' ? <p>Pending: {snapshot.approval.title || 'This generation'} · fee cap  <strong>{snapshot.approval.maxCharge}</strong> Credits</p> : null}
    {editingBudget && budgetRevisable && budget.availableRunBudgetScope
      ? presentation === 'canvas'
        ? <StudioCanvasAssistantBudget renewal={budgetExpired} key={'renew:' + budget.policyRevision + ':' + budget.availableRunBudgetScope.scopeDigest} scope={budget.availableRunBudgetScope} policy={budget} disabled={disabled} onSubmit={revise} onCancel={() => setEditingBudget(false)} />
        : <AssistantRunBudgetEditor renderDisabledHint={feeHint} renewal={budgetExpired} key={'renew:' + budget.policyRevision + ':' + budget.availableRunBudgetScope.scopeDigest} scope={budget.availableRunBudgetScope} policy={budget} disabled={disabled} submitLabel={budgetExpired ? 'Update fee confirmation' : 'Confirm authorization change'} onSubmit={revise} onCancel={() => setEditingBudget(false)} />
      : <><p>{budgetRevisable ? 'Check the authorization, then confirm generation. Chat and finished content are kept; updating authorization is free.' : assistantBudgetRenewalBlockReason(budget)}</p>
        <p>Total cap {budget.absoluteMaxCharge} · settled  {budget.settled} · remaining  {budget.remaining} Credits</p>
        {previzBudgetNeedsReview ? <p role="status">Remaining quota or call count is not enough; maximum fee of this call  {quote?.quotedUpperBound}  credits.</p> : null}</>}
    {recoveryNotice ? <p role="status">{recoveryNotice}</p> : null}
    {error ? <div role="alert"><p>{error}</p>{refreshApprovalAction}</div> : null}
  </AssistantConfirmationSection>
  if (conversational) return <>
    {pageRecovery}
    {approvalAccepted ? <p role="status">Fee confirmed, syncing execution status; do not confirm again.</p> : null}
    {renewalNotice ? <p role="status">{renewalNotice}</p> : null}
    {(recoveryHeld || !store.hasAutomaticIntent(snapshot) || store.getSnapshot().automaticNotice) && confirmable && budgetAvailable ? <AssistantConfirmationSection presentation={presentation} label="Confirm execution after renewing authorization" fallbackClassName="assistant-generation-confirmation" actions={feeHint(<Button type="primary" disabled={disabled} onClick={() => void approve()}>Confirm and continue</Button>, feeBusyReason)}><p>Fee confirmation updated. Check the maximum cost of this call {quote?.quotedUpperBound}, then confirm to continue.</p></AssistantConfirmationSection> : null}
    {waiting ? <AssistantExecutionPanel snapshot={snapshot} capabilities={capabilities} budget={budget} clock={clock} store={store} disabled={disabled} preparing={loading || approvalReconciling} conversational presentation={presentation} recoveryNotice={executionOwnsRecovery ? recoveryNotice : undefined} onLocateTarget={onLocateTarget} /> : null}
    {waiting && planning && !capabilities.planningAvailable ? <p className="assistant-inline-error" role="status">{capabilities.planningUnavailableReason || 'The assistant is unavailable, please try again later.'}</p> : null}
    {planningPreparationBlocked && !expired ? <AssistantConfirmationSection presentation={presentation} label="Creation setup incomplete" fallbackClassName="assistant-inline-error" role="status" actions={feeHint(<Button type={presentation === 'canvas' ? 'default' : 'link'} disabled={disabled} onClick={() => void requestQuote()}>Prepare again</Button>, feeBusyReason)}><span>Creation setup did not finish, please prepare again.</span></AssistantConfirmationSection> : null}
    {waiting && scopeStale ? <AssistantConfirmationSection presentation={presentation} label="Content updated" fallbackClassName="assistant-inline-error" role="status" actions={feeHint(<Button type={presentation === 'canvas' ? 'default' : 'link'} disabled={disabled || !capabilities.planningAvailable} onClick={() => void requestQuote()}>Prepare again</Button>, feeBusyReason || (!capabilities.planningAvailable ? 'Quotes are not available right now' : undefined))}><span>Content updated; it needs to be prepared again.</span></AssistantConfirmationSection> : null}
    {error ? <AssistantConfirmationSection presentation={presentation} label="Fee sync failed" fallbackClassName="assistant-inline-error" role="alert" actions={feeHint(<Button type={presentation === 'canvas' ? 'primary' : 'link'} size="small" disabled={busy || loading} onClick={() => setRefreshEpoch((value) => value + 1)}>{presentation === 'canvas' ? 'Resync' : 'Retry'}</Button>, busy || loading ? 'Processing or verifying the previous action, please wait' : undefined)}><span>{error}</span></AssistantConfirmationSection> : null}
  </>
  return <section className="assistant-card flex min-w-0 flex-col gap-3 rounded-xl border border-[var(--studio-ui-border,rgba(255,255,255,0.15))] p-4" aria-label="Fee approval">
    {pageRecovery}
    {approvalAccepted ? <p role="status" className="m-0 text-xs">Fee confirmed, syncing execution status; do not confirm again.</p> : null}
    {renewalNotice ? <p role="status" className="m-0 text-xs">{renewalNotice}</p> : null}
    {budgetExpired && !budgetRevisable ? <p role="status" className="m-0 text-xs">{assistantBudgetRenewalBlockReason(budget)}</p> : null}
    {budgetExpired ? <div className="flex flex-wrap items-center gap-2" aria-label="Confirm this fee"><p role="status" className="m-0 text-sm">Chat and history are kept. Update the fee confirmation, review the current fee and confirm to continue.</p><Button disabled={disabled || !budgetRevisable} onClick={() => setEditingBudget(true)}>Update fee confirmation</Button></div> : null}
    {budget ? <details className="assistant-run-budget" open={editingBudget || budget.scopeState !== 'CURRENT' ? true : undefined}><summary>Run budget · {budget.mode === 'AUTO' ? 'Auto generate' : 'Manual generate'} · used  {budget.settled}</summary><div className="flex min-w-0 flex-col gap-2" aria-label="Total run budget">
      <strong className="text-sm">Total run budget</strong>
      <p className="m-0 text-sm leading-6">Authorized cap <strong>{budget.absoluteMaxCharge}</strong>; per-call cap  {budget.perCallMaxCharge}  platform balance units.</p>
      <p className="m-0 text-xs leading-5">Reserved  {budget.reserved}; settled  {budget.settled}; available  {budget.remaining}(server calculated).</p>
      <p className="m-0 text-xs leading-5">{budget.mode === 'AUTO' ? 'Auto-run within authorization' : 'Manual confirmation'} · assistant turns {budget.usedIterations}/{budget.maxIterations} · actions {budget.usedOperations}/{budget.maxOperations}<br />Expires: {new Date(budget.expiresAt).toLocaleString()}</p>
      {budget.scopeState !== 'CURRENT' ? <p role="status" className="m-0 text-xs">Context or assistant version changed; the original authorization cannot be used. Refresh the context, reload and explicitly change the budget authorization.</p> : null}
      {budgetExpired ? <p role="status" className="m-0 text-xs">The fee confirmation needs updating; chat and past results are kept.</p> : null}
      {!editingBudget || !budgetRevisable ? <Button disabled={disabled || !budgetRevisable || !budget.availableRunBudgetScope || ['STOPPED', 'SUCCEEDED', 'COMPLETED', 'FAILED'].includes(run.status)} onClick={() => setEditingBudget(true)}>{budgetExpired ? 'Update fee confirmation' : 'Change run authorization'}</Button> : budget.availableRunBudgetScope ? <AssistantRunBudgetEditor renewal={budgetExpired} key={'revise:' + budget.status + ':' + budget.policyRevision + ':' + budget.availableRunBudgetScope.scopeDigest}
        scope={budget.availableRunBudgetScope} policy={budget} disabled={disabled} submitLabel={budgetExpired ? 'Update fee confirmation' : 'Update fee confirmation'} onSubmit={revise} onCancel={() => setEditingBudget(false)} /> : null}
    </div></details> : null}
    {waiting ? <AssistantExecutionPanel snapshot={snapshot} capabilities={capabilities} budget={budget} clock={clock} store={store} disabled={disabled} /> : null}
    {showPlanning ? <><strong className="text-sm">{approval?.status === 'ACCEPTED' ? 'This call is authorized' : waiting && !planning ? 'Waiting for plan confirmation' : 'Fee for this assistant call'}</strong>
    {quote ? <>
      <p className="m-0 text-sm leading-6">Estimated cost {quote.estimatedAmount}; maximum for this call  <strong>{quote.quotedUpperBound}</strong>  platform balance units.</p>
      <p className="m-0 text-xs leading-5 text-[var(--studio-ui-muted,rgba(255,255,255,0.7))]">Model: {quote.modelCode}<br />Quote valid until: {new Date(quote.expiresAt).toLocaleString()}</p>
      <p className="m-0 text-xs leading-5 text-[var(--studio-ui-muted,rgba(255,255,255,0.7))]">This quote covers one main assistant call only; later spending stays within the approved total run cap, which is never raised automatically.</p>
      {!quoteValid || !quote.hardUpperBoundAvailable ? <p role="alert" className="m-0 text-xs text-[var(--studio-danger,#fde68a)]">The quote cannot guarantee a hard fee cap, so it cannot be confirmed yet.</p> : null}
      {invalidated ? <p role="status" className="m-0 text-xs">Run authorization changed and the old quote is void. Requote under the new authorization.</p> : null}
      {approval?.status === 'QUOTED' && expired ? <p role="status" className="m-0 text-xs">Quote expired, please requote.</p> : null}
      {approval?.status === 'QUOTED' && approval.runRevision !== run.stateRevision ? <p role="status" className="m-0 text-xs">Run state changed; the quote must be re-verified.</p> : null}
      {approval?.status === 'ACCEPTED' ? <p role="status" className="m-0 text-xs leading-5">Authorization saved. Actual execution and charges follow the task status.</p> : null}
    </> : null}
    {waiting && !capabilities.planningAvailable ? <p className="m-0 text-sm leading-6 text-[var(--studio-ui-muted,rgba(255,255,255,0.7))]">Message saved.{capabilities.planningUnavailableReason || 'Main assistant calls are not available yet.'}No model generation was started.</p> : null}
    {scopeStale ? <p role="status" className="m-0 text-xs">The old quote's authorization scope is void. Requote and check the scope; nothing is authorized or run automatically.</p> : null}
    {waiting && planning && !approvalAccepted && capabilities.planningAvailable && (!approval || invalidated || (approval.status === 'QUOTED' && expired)) ? <Button loading={loading} disabled={disabled} onClick={() => void requestQuote()}>{expired || invalidated || scopeStale ? 'Requote' : 'View this fee'}</Button> : null}
    {confirmable && approval && !budget && quote?.runBudgetScope ? <AssistantRunBudgetEditor key={'initial:' + approval.approvalId + ':' + quote.runBudgetScope.scopeDigest}
      scope={quote.runBudgetScope} preferredMode={executionPreference} quoteUpperBound={quoteAmount} disabled={disabled} submitLabel="Confirm run cap and approve this fee" onSubmit={approve} /> : null}
    {confirmable && !budget && !quote?.runBudgetScope ? <p role="status" className="m-0 text-xs">Full run authorization scope not received; the fee cannot be confirmed yet.</p> : null}
    {waiting && planning && approval?.status === 'QUOTED' && !expired && budget ? <><Button type="primary" disabled={disabled || !confirmable || !budgetAvailable} onClick={() => void approve()}>{recoveryHeld ? 'Confirm and continue' : 'Confirm this fee'}</Button>{!budgetAvailable ? <p role="status" className="m-0 text-xs">Run quota, count, period or scope is insufficient; verify and change the authorization explicitly.</p> : null}</> : null}
    </> : null}
    {loading ? <p role="status" className="m-0 text-xs">Restoring fee approval…</p> : null}
    {approvalReconciling ? <p role="status" className="m-0 text-xs">Verifying the accepted task; see the run steps. No new quote or generation until verification completes.</p> : null}
    {error ? <><p className="m-0 text-xs text-[var(--studio-danger,#fde68a)]" role="alert">{error}</p><Button disabled={busy || loading} onClick={() => setRefreshEpoch((value) => value + 1)}>Reload fee approval</Button></> : null}
  </section>
}
