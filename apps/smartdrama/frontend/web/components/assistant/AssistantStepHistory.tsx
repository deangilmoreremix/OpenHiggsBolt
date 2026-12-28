'use client'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Button } from 'antd'
import type { AssistantSessionSnapshot } from '~/types/assistant-api'
import type { AssistantSessionStore } from '~/utils/assistant/assistantSessionStore'
import { AssistantStepHistoryStore } from '~/utils/assistant/assistantStepHistory'
import { assistantExecutionStatus, assistantOperationTitle, assistantSavedArtifactCount } from '~/utils/assistant/assistantExecution'
import type { AssistantEffectHandler } from '~/types/assistant-effects'
import { AssistantEffectAction } from './AssistantEffectAction'

export function AssistantStepHistory({ snapshot, store, onLocateTarget }: { snapshot: AssistantSessionSnapshot; store: AssistantSessionStore; onLocateTarget?: AssistantEffectHandler }) {
  const runIds = [...new Set([snapshot.activeRun?.runId, ...[...snapshot.messages].reverse().map((item) => item.runId)].filter((id): id is string => !!id))]
  const [selected, setSelected] = useState('')
  const runId = runIds.includes(selected) ? selected : runIds[0]
  if (!runId) return null
  return <section aria-label="Run step history" className="flex flex-col gap-2">
    {runIds.length > 1 ? <details><summary className="cursor-pointer text-xs">Choose the step's round</summary><div className="flex flex-wrap gap-2">{runIds.map((id, index) => <Button key={id} size="small" type={id === runId ? 'primary' : 'default'} onClick={() => setSelected(id)}>{index === 0 ? 'Latest round' : 'Past round ' + index}</Button>)}</div></details> : null}
    <StepList key={snapshot.sessionId + ':' + runId} snapshot={snapshot} store={store} runId={runId} onLocateTarget={onLocateTarget} />
  </section>
}

function StepList({ snapshot, store, runId, onLocateTarget }: { snapshot: AssistantSessionSnapshot; store: AssistantSessionStore; runId: string; onLocateTarget?: AssistantEffectHandler }) {
  const history = useMemo(() => new AssistantStepHistoryStore(store.api, snapshot.sessionId, runId), [store, snapshot.sessionId, runId])
  const state = useSyncExternalStore(history.subscribe, history.getSnapshot, history.getSnapshot)
  useEffect(() => { history.activate(); return history.dispose }, [history])
  useEffect(() => { history.observe(snapshot) }, [history, snapshot])
  return <details onToggle={(event) => { if (event.currentTarget.open && !history.getSnapshot().loaded) void history.refresh() }}>
    <summary className="cursor-pointer text-xs">Run steps and recovery status{state.items.length ? ' · read ' + state.items.length + ' items' : ''}</summary>
    <div className="mt-2 flex flex-col gap-2">
      <p className="text-xs">Newest first. History pages reflect state at load time; refresh checks the latest page and does not retry or execute.</p>
      {state.runStatus ? <p role="status" className="text-xs">Round status: {assistantExecutionStatus(state.runStatus)}</p> : null}
      <p className="text-xs">A completed step only means it ran. Check actual artifacts and canvas nodes for generation success.</p>
      <Button size="small" loading={state.loading} onClick={() => void history.refresh()}>Refresh steps</Button>
      {state.error ? <p role="alert" className="text-xs">{state.error}</p> : null}
      <ol className="list-inside list-decimal space-y-3 text-xs leading-6">{state.items.map((step) => {
        const savedArtifactCount = assistantSavedArtifactCount(step.outputArtifactRefs)
        return <li key={step.stepId}>
        {assistantOperationTitle(step.operationKind || step.stepKind)} · {assistantExecutionStatus(step.status)} · attempt  {step.attemptNo} {' '}
        {step.toolCode ? <span className="block">Tool: {step.toolCode}</span> : null}
        {state.runStatus === 'STOPPED' && step.status === 'PREPARING' && step.providerAcceptanceState === 'NOT_SUBMITTED' && !step.mediaTaskId && !step.approvalId ? <p role="status">This round was stopped. These are preparation records from before; no generation was submitted.</p> : null}
        {step.providerAcceptanceState === 'UNKNOWN' ? <p role="status">Upstream acceptance unverified; do not generate again.</p> : null}
        {step.safeMessage ? <p role="alert">{step.safeMessage}</p> : null}
        {savedArtifactCount ? <span className="block">Saved {savedArtifactCount}  artifacts; open them in the artifact list.</span> : null}
        {step.effects?.map((effect) => <AssistantEffectAction key={effect.effectId} effect={effect} onLocateTarget={onLocateTarget} />)}
      </li>})}</ol>
      {state.loaded && !state.items.length ? <p className="text-xs">No step records in this round.</p> : null}
      {state.nextCursor ? <Button size="small" loading={state.loading} onClick={() => void history.more()}>Load earlier steps</Button> : null}
    </div>
  </details>
}
