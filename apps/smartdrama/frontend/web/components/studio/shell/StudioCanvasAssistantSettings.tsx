'use client'

import { useContext, useEffect, useState } from 'react'
import { Button, Input, Modal, Segmented } from 'antd'
import { useAssistantBudgetRenewal } from '@/hooks/assistant/useAssistantBudgetRenewal'
import type { AssistantSessionSnapshot } from '@/types/assistant-api'
import type { AssistantRunBudgetPolicy, CanvasBudget } from '@/types/assistant-budget'
import { assistantBudgetUnits } from '@/utils/assistant/assistantBudget'
import { assistantBudgetCanRenew, assistantBudgetExpired, assistantBudgetRenewalBlockReason } from '@/utils/assistant/assistantBudgetRecovery'
import { assistantErrorCode, assistantErrorMessage } from '@/utils/assistant/assistantRequestCoordinator'
import type { AssistantSessionStore } from '@/utils/assistant/assistantSessionStore'
import { StudioCanvasAssistantBudget } from './StudioCanvasAssistantBudget'
import { StudioWorkspaceModalProvider } from './StudioWorkspaceModalProvider'
import { StudioOverlayActiveContext, useStudioEscapeLayer } from '@/hooks/studio/useStudioEscapeLayer'
import './studio-canvas-assistant-settings.css'

function isHistoricalRun(status?: string) {
  return status != null && ['SUCCEEDED', 'COMPLETED', 'FAILED', 'STOPPED', 'CANCELLED'].includes(status)
}

type SettingsProps = {
  open: boolean
  onClose: () => void
  snapshot?: AssistantSessionSnapshot | null
  store: AssistantSessionStore
  busy: boolean
  budgetKey?: string | null
  budget?: CanvasBudget
  onSave: (value?: CanvasBudget) => void
}

export function StudioCanvasAssistantSettingsDialog({ open, ...props }: SettingsProps) {
  const active = useContext(StudioOverlayActiveContext)
  useStudioEscapeLayer(open && active, props.onClose)
  useEffect(() => {
    if (open && !active) props.onClose()
  }, [active, open, props.onClose])
  return <StudioWorkspaceModalProvider rootClassName="create-flow-modal canvas-assistant-settings">
    <Modal title="Canvas assistant settings" open={open && active} onCancel={props.onClose} footer={null} width={520} destroyOnHidden>
      <CanvasAssistantSettingsSections {...props} />
    </Modal>
  </StudioWorkspaceModalProvider>
}

function CanvasAssistantSettingsSections({
  onClose, snapshot, store, busy, budgetKey, budget, onSave
}: Omit<SettingsProps, 'open'>) {
  const [section, setSection] = useState<'run' | 'defaults'>(() =>
    snapshot?.activeRun && !isHistoricalRun(snapshot.activeRun.status) ? 'run' : 'defaults')
  const hasRun = Boolean(snapshot?.activeRun)
  const visibleSection = !hasRun ? 'defaults' : !budgetKey ? 'run' : section
  return <>
    {hasRun && budgetKey ? <Segmented block value={visibleSection} aria-label="Budget scope"
      options={[{ label: 'This round', value: 'run' }, { label: 'Later rounds', value: 'defaults' }]}
      onChange={setSection} /> : null}
    {snapshot?.activeRun ? <section hidden={visibleSection !== 'run'} className="canvas-assistant-settings__section">
      <StudioCanvasAssistantSettings key={snapshot.sessionId} snapshot={snapshot} store={store} busy={busy} />
    </section> : null}
    <section hidden={visibleSection !== 'defaults'} className="canvas-assistant-settings__section">
      {budgetKey ? <StudioCanvasBudgetDefaults key={budgetKey} budget={budget} onSave={onSave} onClose={onClose} />
        : <p role="status">Connect the canvas to set a budget.</p>}
    </section>
  </>
}

export function StudioCanvasBudgetDefaults({ budget, onSave, onClose }: {
  budget?: CanvasBudget
  onSave: (value?: CanvasBudget) => void
  onClose?: () => void
}) {
  const [total, setTotal] = useState(budget?.absoluteMaxCharge ?? '')
  const [perCall, setPerCall] = useState(budget?.perCallMaxCharge ?? '')
  const [feedback, setFeedback] = useState<{ error: boolean; text: string }>()
  const save = (value?: CanvasBudget) => {
    try {
      onSave(value)
      if (!value) { setTotal(''); setPerCall('') }
      setFeedback({ error: false, text: value ? 'Saved; new chats use this budget.' : 'System default budget restored.' })
    } catch (cause) { setFeedback({ error: true, text: assistantErrorMessage(cause) }) }
  }
  return <form className="canvas-assistant-budget-defaults" onSubmit={event => {
    event.preventDefault()
    const absoluteMaxCharge = total.trim(), perCallMaxCharge = perCall.trim()
    const totalUnits = assistantBudgetUnits(absoluteMaxCharge), callUnits = assistantBudgetUnits(perCallMaxCharge)
    if (totalUnits === null || callUnits === null || callUnits > totalUnits) {
      setFeedback({ error: true, text: 'Enter a valid credit amount, up to four decimals. Per-run cap cannot exceed total cap.' })
      return
    }
    save({ absoluteMaxCharge, perCallMaxCharge })
  }}>
    <p className="canvas-assistant-settings__description">Set the credit cap for new assistant runs.</p>
    <div className="canvas-assistant-settings__fields">
      <label>Total cap per round<Input inputMode="decimal" suffix="Credits" status={feedback?.error ? 'error' : undefined}
        value={total} onChange={event => { setTotal(event.target.value); setFeedback(undefined) }} /></label>
      <label>Cap per run<Input inputMode="decimal" suffix="Credits" status={feedback?.error ? 'error' : undefined}
        value={perCall} onChange={event => { setPerCall(event.target.value); setFeedback(undefined) }} /></label>
    </div>
    {feedback ? <p className="canvas-assistant-settings__feedback" role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p> : null}
    <div className="canvas-assistant-settings__actions">
      {budget ? <Button className="canvas-assistant-settings__restore" type="text" onClick={() => save()}>Restore default</Button> : null}
      <div className="canvas-assistant-settings__primary-actions">
        {onClose ? <Button onClick={onClose}>Cancel</Button> : null}
        <Button htmlType="submit" type="primary">Save budget</Button>
      </div>
    </div>
  </form>
}

export function StudioCanvasAssistantSettings({ snapshot, store, busy }: {
  snapshot: AssistantSessionSnapshot
  store: AssistantSessionStore
  busy: boolean
}) {
  const run = snapshot.activeRun
  const runId = run?.runId
  const revision = run?.stateRevision
  const [read, setRead] = useState<{ runId: string; revision: number; budget?: AssistantRunBudgetPolicy; error?: string }>()
  const [refresh, setRefresh] = useState(0)
  const result = read && read.runId === runId && read.revision === revision ? read : undefined
  const budget = result?.budget ?? null
  const expired = assistantBudgetExpired(budget)
  const historical = isHistoricalRun(run?.status)
  const { revise, renewing, renewalNotice } = useAssistantBudgetRenewal(snapshot, budget, store,
    busy || historical || run?.stopRequested === true, () => setRefresh(value => value + 1))

  useEffect(() => {
    if (!runId || revision === undefined) return
    let current = true
    void store.api.budgetDetail(runId).then(budget => {
      if (!current) return
      if (budget.runId !== runId || budget.runRevision !== revision) {
        setRead({ runId, revision, error: 'Authorization updated, reload.' })
        return
      }
      setRead({ runId, revision, budget })
    }).catch(error => {
      if (current) setRead({ runId, revision, error: assistantErrorCode(error) === 'RUN_BUDGET_NOT_FOUND' ? undefined : assistantErrorMessage(error) })
    })
    return () => { current = false }
  }, [store, runId, revision, refresh])

  useEffect(() => {
    if (!budget || expired) return
    const remaining = Date.parse(budget.expiresAt) - Date.now()
    const timer = setTimeout(() => setRefresh(value => value + 1), Math.max(0, remaining))
    return () => clearTimeout(timer)
  }, [budget, expired])

  return <div className="assistant-panel">
    <p className="canvas-assistant-settings__description">Adjust this round's credit cap, execution mode and expiry.</p>
    {!runId || result && !budget && !result.error ? <p role="status">Send a message first, then adjust this round's budget here.</p> : null}
    {runId && !result ? <p role="status">Loading budget…</p> : null}
    {result?.error ? <div role="alert"><p>{result.error}</p><Button onClick={() => { setRead(undefined); setRefresh(value => value + 1) }}>Reload</Button></div> : null}
    {budget ? <>
      <dl className="canvas-assistant-settings__usage">
        {[['Used', budget.settled], ['Reserved ', budget.reserved], ['Credits left', budget.remaining]].map(([label, value]) =>
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      {historical ? <p role="status">Round ended. Adjust the budget after starting a new one.</p>
        : expired && !assistantBudgetCanRenew(budget) ? <p role="status">{assistantBudgetRenewalBlockReason(budget)}</p>
        : budget.availableRunBudgetScope ? <StudioCanvasAssistantBudget
          key={budget.policyRevision + ':' + budget.authorizationRevision + ':' + budget.availableRunBudgetScope.scopeDigest}
          scope={budget.availableRunBudgetScope} policy={budget} renewal={expired} settings
          disabled={busy || renewing || run?.hasActiveTasks === true || run?.stopRequested === true}
          onSubmit={input => revise(input, expired)} />
        : <p role="status">Authorization scope unavailable.</p>}
    </> : null}
    {renewalNotice ? <p role="status">{renewalNotice}</p> : null}
  </div>
}
