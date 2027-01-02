'use client'

import { useId, useState, type ReactNode } from 'react'
import { Button } from 'antd'
import type { AssistantRunBudgetInput, AssistantRunBudgetPolicy, AssistantRunBudgetScope } from '~/types/assistant-budget'
import { assistantRunBudgetInput, type AssistantBudgetFormValues } from '~/utils/assistant/assistantBudget'
import { assistantErrorMessage } from '~/utils/assistant/assistantRequestCoordinator'
import './assistant-confirmation.css'

function localDateTime(value: string) {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''
}

/** All hosts edit the same draft and submit through the existing authoritative validator. */
export function AssistantRunBudgetEditor({ scope, policy, preferredMode = 'MANUAL', quoteUpperBound, disabled, submitLabel, onSubmit, onCancel, renewal = false, settings = false, renderDisabledHint = control => control }: {
  renderDisabledHint?: (control: ReactNode, reason?: string) => ReactNode
  renewal?: boolean; settings?: boolean
  scope: AssistantRunBudgetScope; policy?: AssistantRunBudgetPolicy; quoteUpperBound?: string; disabled: boolean
  preferredMode?: 'MANUAL' | 'AUTO'
  submitLabel: string; onSubmit: (value: AssistantRunBudgetInput) => Promise<unknown>; onCancel?: () => void
}) {
  const modeName = useId()
  const initialMode = policy?.mode || (scope.availableModes.includes(preferredMode) ? preferredMode : scope.availableModes[0] || 'MANUAL')
  const [values, setValues] = useState<AssistantBudgetFormValues>(() => ({
    mode: initialMode, absoluteMaxCharge: policy?.absoluteMaxCharge || quoteUpperBound || '',
    perCallMaxCharge: policy?.perCallMaxCharge || quoteUpperBound || '', maxIterations: policy?.maxIterations || 1,
    maxOperations: policy?.maxOperations || 1, automaticConsent: false,
    expiresAt: localDateTime(!renewal && policy?.expiresAt || new Date(Date.now() + Math.min(scope.maxTtlSeconds, 3600) * 1000 - 1000).toISOString())
  }))
  const [previousMode, setPreviousMode] = useState(initialMode)
  const [error, setError] = useState<string | null>(null)
  if (!policy && previousMode !== initialMode) {
    setPreviousMode(initialMode)
    setValues(previous => ({ ...previous, mode: initialMode, automaticConsent: false }))
  }
  const update = <K extends keyof AssistantBudgetFormValues>(key: K, value: AssistantBudgetFormValues[K]) => {
    setError(null); setValues(previous => ({ ...previous, [key]: value }))
  }
  const submit = async () => {
    if (disabled) return
    try { const input = assistantRunBudgetInput(scope, values, { policy, quoteUpperBound }); setError(null); await onSubmit(input) }
    catch (cause) { setError(assistantErrorMessage(cause)) }
  }
  return <div className="assistant-budget-editor" aria-label="Run budget authorization">
    <dl className="assistant-budget-summary">
      <div><dt>Total cap for this round</dt><dd>{values.absoluteMaxCharge || 'Not set'}<small>Credits</small></dd></div>
      <div><dt>Max per call</dt><dd>{values.perCallMaxCharge || 'Not set'}<small>Credits</small></dd></div>
    </dl>
    <p className="assistant-budget-caption">{values.mode === 'AUTO' ? 'Auto-run within authorization' : 'Confirm manually'} · up to {values.maxIterations}  turns / {values.maxOperations}  actions<br />Valid until {new Date(values.expiresAt).toLocaleString()}; later calls share the total.</p>
    <details className="assistant-budget-details" open={settings || undefined}><summary>Adjust quota and execution mode</summary>
      <div className="assistant-budget-settings">
        <label>Total cap for this round<input className="assistant-field" inputMode="decimal" value={values.absoluteMaxCharge} disabled={disabled} onChange={event => update('absoluteMaxCharge', event.target.value)} /></label>
        <label>Per-call cap<input className="assistant-field" inputMode="decimal" value={values.perCallMaxCharge} disabled={disabled} onChange={event => update('perCallMaxCharge', event.target.value)} /></label>
        <label>Max assistant turns<input className="assistant-field" type="number" min={Math.max(1, policy?.usedIterations || 0)} max={scope.maxIterations} step={1} value={values.maxIterations} disabled={disabled} onChange={event => update('maxIterations', Number(event.target.value))} /></label>
        <label>Max actions<input className="assistant-field" type="number" min={Math.max(1, policy?.usedOperations || 0)} max={scope.maxOperations} step={1} value={values.maxOperations} disabled={disabled} onChange={event => update('maxOperations', Number(event.target.value))} /></label>
        <label className="assistant-budget-settings__wide">Authorization expiry<input className="assistant-field" type="datetime-local" value={values.expiresAt} disabled={disabled} onChange={event => update('expiresAt', event.target.value)} /></label>
      </div>
      <fieldset className="assistant-budget-modes" disabled={disabled}><legend>Execution mode</legend>
        {scope.availableModes.map(mode => <label key={mode}><input type="radio" name={modeName} checked={values.mode === mode} onChange={() => { update('mode', mode); update('automaticConsent', false) }} />{mode === 'AUTO' ? 'Auto-run within authorization' : 'Manual confirmation'}</label>)}
      </fieldset>
    </details>
    <details className="assistant-budget-details"><summary>{policy ? 'Settled ' + policy.settled + ' credits · view usage and authorization scope' : 'View this authorization scope'}</summary>
      <div className="assistant-budget-scope">
        {policy ? <p>Settled {policy.settled}, reserved  {policy.reserved}; used  {policy.usedIterations}  turns, {policy.usedOperations}  actions. Updating authorization does not reset history.</p> : null}
        <p>Model: {scope.allowedModelCodes.join(', ') || 'None'}</p><p>Tool: {scope.allowedToolCodes.join(', ') || 'None'}</p>
        <p>Capabilities: {scope.allowedCapabilityCodes.join(', ') || 'None'}; media types: {scope.allowedMediaTypes.join(', ') || 'None'}</p>
        {scope.targetRefs.length ? scope.targetRefs.map((ref, index) => <p key={index}>Target: {ref.kind} · {ref.objectId || ref.entityId || ref.scriptId || ref.resourceId || ref.workspaceId || ref.projectId}{ref.version ? ' · version ' + ref.version : ''}{ref.reason ? ' · ' + ref.reason : ''}</p>) : <p>No write target</p>}
        <p>Still confirmed separately: {scope.automaticForbiddenOperationKinds.join(', ') || 'no extra categories'}. Adopting artifacts and external publishing are never authorized by auto mode.</p>
      </div>
    </details>
    {values.mode === 'AUTO' ? <label className="assistant-budget-consent"><input type="checkbox" checked={values.automaticConsent} disabled={disabled} onChange={event => update('automaticConsent', event.target.checked)} /><span>Allow automatic execution within the quota, count, period and scope above; anything beyond needs new confirmation.</span></label> : null}
    {renewal ? <p className="assistant-budget-caption">Updating authorization is free and runs no model; new calls may incur fees.</p> : null}
    {error ? <p role="alert">{error}</p> : null}
    <div className="assistant-decision__actions">{renderDisabledHint(<Button type="primary" disabled={disabled || values.mode === 'AUTO' && !values.automaticConsent} onClick={() => void submit()}>{submitLabel}</Button>, disabled ? 'Verifying fees or processing the last action; wait for sync before continuing' : values.mode === 'AUTO' && !values.automaticConsent ? 'Confirm the auto-run authorization scope first' : undefined)}{onCancel ? renderDisabledHint(<Button type="text" disabled={disabled} onClick={onCancel}>Back</Button>, disabled ? 'Verifying fees or processing the last action; wait for sync before going back' : undefined) : null}</div>
  </div>
}
