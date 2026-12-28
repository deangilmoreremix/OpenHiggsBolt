'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AppstoreOutlined, CloseOutlined } from '@ant-design/icons'
import { message } from 'antd'
import { StudioCanvasPopover } from '@/components/studio/canvas/StudioCanvasPopover'
import type { StudioCanvasNode } from '@/types/studio'
import type { BillingQuoteRequest, UserModelListItem } from '@/types/business-api'
import type { CanvasProjectWorkspaceRuntime } from '@/hooks/studio/useCanvasProjectWorkspace'
import type { CanvasRuntimeGroup, CanvasRuntimeMember, CanvasRuntimeRun } from '@/types/canvas-runtime-api'
import { canvasRuntimeCancel, canvasRuntimeGroups, canvasRuntimeMembers, canvasRuntimeModels, canvasRuntimeRespond, canvasRuntimeRunDetail, canvasRuntimeRunHistory } from '@/utils/business/canvasRuntime'
import { canvasUserModelList } from '@/utils/business/model'
import { useCanvasBillingQuote } from '@/hooks/studio/useCanvasBillingQuote'
import { studioCanvasQuoteCredits } from '@/utils/studio/studioCanvasQuoteDisplay'
import { canvasErrorMessage } from '@/utils/canvas/canvasErrorMessage'
import { canvasOperationId } from '@/utils/canvas/canvasId'
import { canvasGenerationCapability } from '@/utils/studio/canvasGenerationModels'
import { getStudioComposerPopupContainer } from '@/utils/studio/studioComposerPopupContainer'
import {
  compatibleCanvasRuntimeMembers,
  studioRuntimeMemberTypeCopy,
  studioRuntimeNodeKindLabel,
  studioRuntimeOutputKind,
  studioRuntimeRunLabel,
  studioRuntimeStatusCopy,
  type StudioRuntimeWorkspaceView
} from '@/utils/studio/studioRuntimeWorkspace'
import { StudioComposerChip } from './StudioComposerChip'
import { StudioCreatorPanel } from './StudioCreatorPanel'
import './studio-runtime-workspace.css'
import { useStudioSkillWorkspace } from '@/components/studio/skills/StudioSkillWorkspaceProvider'
import { MuapiModelPicker, muapiPickerKind } from '@/components/model-picker/MuapiModelPicker'

const FINAL = new Set(['SUCCEEDED', 'FAILED', 'CANCELED'])

function runError(run: CanvasRuntimeRun): string {
  const details = run.errorDetails
  return [run.errorMessage, details?.reason, details?.field ? `Field: ${details.field}` : '',
    details?.allowedValues?.length ? `Allowed values: ${details.allowedValues.join(', ')}` : '']
    .filter(Boolean).join('；') || 'Run failed'
}

export function StudioRuntimePanel({ node, runtime }: { node: StudioCanvasNode; runtime: CanvasProjectWorkspaceRuntime }) {
  const skillWorkspace = useStudioSkillWorkspace()
  const workspaceId = String(runtime.project?.workspace.workspaceId || '')
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<StudioRuntimeWorkspaceView>('run')
  const [loading, setLoading] = useState(false)
  const [groups, setGroups] = useState<CanvasRuntimeGroup[]>([])
  const [groupCode, setGroupCode] = useState('')
  const [members, setMembers] = useState<CanvasRuntimeMember[]>([])
  const [groupModelCount, setGroupModelCount] = useState<number | null>(null)
  const [memberCode, setMemberCode] = useState('')
  const [modelSelection, setModelSelection] = useState<{ memberCode: string; modelCode: string } | null>(null)
  const [prompt, setPrompt] = useState(node.data.prompt || '')
  const [runSelection, setRunSelection] = useState<{ workspaceId: string; nodeId: string; value: CanvasRuntimeRun } | null>(null)
  const [answer, setAnswer] = useState('')
  const [historySelection, setHistorySelection] = useState<{ workspaceId: string; nodeId: string; items: CanvasRuntimeRun[] } | null>(null)
  const invokingRef = useRef(false)
  const run = runSelection?.workspaceId === workspaceId && runSelection.nodeId === node.id ? runSelection.value : null
  const history = historySelection?.workspaceId === workspaceId && historySelection.nodeId === node.id
    ? historySelection.items : []
  const setRun = useCallback((value: CanvasRuntimeRun | null) => {
    setRunSelection(value ? { workspaceId, nodeId: node.id, value } : null)
  }, [workspaceId, node.id])
  const setHistory = useCallback((items: CanvasRuntimeRun[]) => {
    setHistorySelection({ workspaceId, nodeId: node.id, items })
  }, [workspaceId, node.id])
  const prependHistory = useCallback((value: CanvasRuntimeRun) => {
    setHistorySelection((current) => {
      const items = current?.workspaceId === workspaceId && current.nodeId === node.id ? current.items : []
      return { workspaceId, nodeId: node.id,
        items: [value, ...items.filter((item) => String(item.runId) !== String(value.runId))] }
    })
  }, [workspaceId, node.id])
  const selectedRunId = String(run?.runId || '')
  const selectedRunStatus = run?.status
  const observeRun = runtime.observeRun
  const member = members.find((item) => item.memberCode === memberCode)
  const modelCode = modelSelection?.memberCode === memberCode && member?.models.some((item) => item.modelCode === modelSelection.modelCode)
    ? modelSelection.modelCode : member?.defaultModelCode || member?.models[0]?.modelCode || ''
  const model = member?.models.find((item) => item.modelCode === modelCode)
  const expectedKind = studioRuntimeOutputKind(node.data.kind) ?? 'VIDEO'
  const [catalogSelection, setCatalogSelection] = useState<{ key: string; item: UserModelListItem | null }>({ key: '', item: null })
  const catalogKey = `${expectedKind}:${modelCode}`
  useEffect(() => {
    if (!open || !modelCode) return
    let active = true
    const modelType = expectedKind.toLowerCase() as 'text' | 'image' | 'video'
    void canvasUserModelList({ modelType,
      ...(modelType === 'text' ? {} : { generateMode: canvasGenerationCapability(modelType, false) }) })
      .then((items) => { if (active) setCatalogSelection({ key: catalogKey,
        item: items.find((item) => item.modelCode === modelCode) ?? null }) })
      .catch(() => { if (active) setCatalogSelection({ key: catalogKey, item: null }) })
    return () => { active = false }
  }, [open, catalogKey, expectedKind, modelCode])
  const projection = catalogSelection.key === catalogKey ? catalogSelection.item : null
  const billingRequest: BillingQuoteRequest | null = !open || !member || !model || !projection || !prompt.trim()
    ? null : expectedKind === 'TEXT'
      ? { quoteType: 'MEDIA_TEXT', payload: { modelName: model.modelCode, prompt: prompt.trim() } }
      : expectedKind === 'IMAGE'
        ? { quoteType: 'MEDIA_IMAGE_PRICING', payload: { modelCode: model.modelCode,
            generateMode: 'TEXT_TO_IMAGE', imageCount: 1, expectedImageCount: 1,
            ...(model.capability?.defaultSize ? { size: model.capability.defaultSize, resolution: model.capability.defaultSize } : {}) } }
        : { quoteType: 'MEDIA_VIDEO', payload: { modelName: model.modelCode,
            capabilityCode: projection.capabilityCode, prompt: prompt.trim(),
            ...(model.capability?.defaultDurationSeconds ? { durationSeconds: model.capability.defaultDurationSeconds } : {}),
            ...(model.capability?.defaultAspectRatio ? { aspectRatio: model.capability.defaultAspectRatio } : {}) } }
  const billing = useCanvasBillingQuote(billingRequest)
  const quotedCredits = studioCanvasQuoteCredits(billing.quote)
  const quoteError = billing.error || (billing.quote?.matched === false ? 'No billing rule for these parameters' : '')
  const nodeLabel = studioRuntimeNodeKindLabel(node.data.kind)
  const invokeDisabled = loading || !runtime.canEdit || !member || !model || runtime.isNodeBusy(node.id)
    || quotedCredits == null
  const invokeReason = loading
    ? 'Submitting run'
    : !runtime.canEdit
      ? 'This account has view-only access'
      : runtime.isNodeBusy(node.id)
        ? 'This node is generating'
        : !member
          ? 'Choose a capability'
          : !model
            ? 'No model for this capability'
            : ''

  useEffect(() => {
    if (!open) return
    let active = true
    canvasRuntimeGroups({ pageSize: 100 }).then((result) => {
      if (!active) return
      setGroups(result.data)
      if (!groupCode && result.data.length) setGroupCode(result.data[0].groupCode)
    }).catch((error) => message.error(canvasErrorMessage(error, 'Failed to load capability catalog')))
    return () => { active = false }
  }, [open, groupCode])

  useEffect(() => {
    if (!open || !groupCode) return
    let active = true
    canvasRuntimeMembers({ groupCode, pageSize: 100 }).then((result) => {
      if (!active) return
      const compatible = compatibleCanvasRuntimeMembers(result.data, expectedKind)
      setMembers(compatible)
      setMemberCode((current) => compatible.some((item) => item.memberCode === current) ? current : compatible[0]?.memberCode || '')
    }).catch((error) => message.error(canvasErrorMessage(error, 'Failed to load capability members')))
    void canvasRuntimeModels({ groupCode, pageSize: 100 }).then((result) => {
      if (active) setGroupModelCount(result.total)
    }).catch(() => { if (active) setGroupModelCount(null) })
    return () => { active = false }
  }, [open, groupCode, expectedKind])

  useEffect(() => {
    if (!open || !workspaceId) return
    let active = true
    void canvasRuntimeRunHistory({ workspaceId, nodeObjectId: node.id, pageSize: 20 })
      .then((result) => { if (active) setHistory(result.items) })
      .catch((error) => { if (active) message.error(canvasErrorMessage(error, 'Failed to load run history')) })
    return () => { active = false }
  }, [open, node.id, workspaceId, setHistory])

  useEffect(() => {
    if (!open || !workspaceId || !selectedRunId || !selectedRunStatus || FINAL.has(selectedRunStatus)) return
    let active = true
    let inFlight = false
    let trailing = false
    let errorShown = false
    const refresh = () => {
      if (inFlight) { trailing = true; return }
      inFlight = true
      void (async () => {
        do {
          trailing = false
          try {
            const detail = await canvasRuntimeRunDetail(selectedRunId)
            if (active && String(detail.runId) === selectedRunId
              && (detail.workspaceId == null || String(detail.workspaceId) === workspaceId)
              && (detail.nodeObjectId == null || detail.nodeObjectId === node.id)) {
              errorShown = false
              setRun(detail)
            }
          } catch (error) {
            if (active && !errorShown) {
              errorShown = true
              message.error(canvasErrorMessage(error, 'Failed to load run status'))
            }
          }
        } while (active && trailing)
        inFlight = false
      })()
    }
    const unsubscribe = observeRun(selectedRunId, node.id, refresh)
    refresh()
    return () => { active = false; unsubscribe() }
  }, [open, workspaceId, selectedRunId, selectedRunStatus, node.id, observeRun, setRun])

  const invoke = async () => {
    if (invokingRef.current || !member || !model) return
    invokingRef.current = true
    setLoading(true)
    try {
      if (quotedCredits == null) throw new Error('Wait for the server quote before running')
      if (!projection?.capabilityCode) throw new Error('Model returned no submittable capability code; refresh the catalog')
      const result = await runtime.invokeMember(node.id, {
        memberType: member.memberType,
        memberCode: member.memberCode,
        prompt,
        modelCode: model.modelCode,
        capabilityCode: projection.capabilityCode,
        ...(expectedKind === 'IMAGE' && model.capability?.defaultSize ? { size: model.capability.defaultSize } : {}),
        ...(expectedKind === 'IMAGE' ? { expectedImageCount: 1 } : {}),
        ...(expectedKind === 'VIDEO' && model.capability?.defaultDurationSeconds
          ? { durationSeconds: model.capability.defaultDurationSeconds } : {}),
        ...(expectedKind === 'VIDEO' && model.capability?.defaultAspectRatio
          ? { aspectRatio: model.capability.defaultAspectRatio } : {})
      })
      setRun(result)
      prependHistory(result)
      if (result.status === 'FAILED') message.error(runError(result))
    } catch (error) {
      message.error(canvasErrorMessage(error, 'Capability run failed'))
    } finally {
      invokingRef.current = false
      setLoading(false)
    }
  }

  const workspace = (
    <div className="studio-runtime-workspace" role="dialog" aria-label="Canvas capability workbench" aria-busy={loading}>
      <header className="studio-runtime-workspace__header">
        <div className="studio-runtime-workspace__tabs" role="tablist" aria-label="Workbench views">
          <button type="button" role="tab" aria-label="Open capability run" aria-selected={view === 'run'} className={view === 'run' ? 'is-active' : ''} onClick={() => setView('run')}>Run capability</button>
          <button type="button" role="tab" aria-label="Open my definitions" aria-selected={view === 'library'} className={view === 'library' ? 'is-active' : ''} onClick={() => { if (skillWorkspace) { setOpen(false); skillWorkspace.openManager() } else setView('library') }}>My definitions</button>
        </div>
        <p className="studio-runtime-workspace__binding">Bind {nodeLabel}</p>
        <button type="button" className="studio-runtime-workspace__close" aria-label="Close workbench" onClick={() => setOpen(false)}>
          <CloseOutlined />
        </button>
      </header>
      {view === 'library' && !skillWorkspace ? <StudioCreatorPanel /> : (
        <div className="studio-runtime-workspace__body">
          <aside className="studio-runtime-workspace__rail" aria-label="Capability groups">
            {groups.length ? groups.map((item) => (
              <button
                key={item.groupCode}
                type="button"
                className={groupCode === item.groupCode ? 'is-active' : ''}
                onClick={() => { setGroupCode(item.groupCode); setMemberCode(''); setRun(null) }}
              >
                <strong>{item.name}</strong>
                {item.description ? <small>{item.description}</small> : null}
              </button>
            )) : <p className="studio-runtime-workspace__empty">No capability groups</p>}
          </aside>
          <section className="studio-runtime-workspace__catalog" aria-label="Agent / Skill">
            <header>
              <strong>Choose capability</strong>
              <span>Only show members that can write{nodeLabel} </span>
            </header>
            <div className="studio-runtime-workspace__cards">
              {members.length ? members.map((item) => (
                <button
                  key={item.memberCode}
                  type="button"
                  className={`studio-runtime-workspace__card${memberCode === item.memberCode ? ' is-active' : ''}`}
                  onClick={() => { setMemberCode(item.memberCode); setRun(null) }}
                >
                  <span className="studio-runtime-workspace__card-kicker">{studioRuntimeMemberTypeCopy(item.memberType)}</span>
                  <strong>{item.name}</strong>
                  <small>{item.description || item.memberCode}</small>
                </button>
              )) : <p className="studio-runtime-workspace__empty">No capability in this group matches the node</p>}
            </div>
          </section>
          <section className="studio-runtime-workspace__bench" aria-label="Run console">
            <header>
              <strong>{member?.name || 'Run console'}</strong>
              {groupModelCount !== null ? <span>This group {groupModelCount}  models; only allowed ones are shown</span> : <span>Results are written to this node's history</span>}
            </header>
            {muapiPickerKind((member?.models || []).map((item) => item.modelCode)) ? (
              <MuapiModelPicker className="w-full" key={memberCode} kind={muapiPickerKind(member!.models.map((item) => item.modelCode))!} value={modelCode}
                options={member!.models.map((item) => ({ code: item.modelCode, name: item.modelName || item.modelCode }))}
                onSelect={(code) => setModelSelection({ memberCode, modelCode: code })} onClose={() => {}} />
            ) : (
            <div className="studio-runtime-workspace__models" role="list" aria-label="Model">
              {(member?.models || []).map((item) => (
                <button
                  key={item.modelCode}
                  type="button"
                  role="listitem"
                  className={modelCode === item.modelCode ? 'is-active' : ''}
                  onClick={() => setModelSelection({ memberCode, modelCode: item.modelCode })}
                >{item.modelName || item.modelCode}</button>
              ))}
              {!member?.models.length ? <p className="studio-runtime-workspace__empty">Choose a capability first</p> : null}
            </div>
            )}
            <label className="studio-runtime-workspace__prompt">
              Type here
              <textarea
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                rows={5}
                maxLength={100000}
                placeholder="Enter the request for this run"
              />
            </label>
            {member && model ? <p className="studio-runtime-workspace__quote" role="status">
              {quotedCredits != null && !quoteError
                ? `${member.memberType === 'AGENT' ? 'Estimated per model call' : 'Estimate for this model call'}：${billing.quote?.isFree ? 'Free' : `${quotedCredits} credits`}${member.memberType === 'AGENT' ? '; multi-step runs may cost extra' : ''}` : '\u00a0'}
            </p> : null}
            <button
              type="button"
              className="studio-runtime-workspace__primary"
              disabled={invokeDisabled}
              title={invokeReason || undefined}
              onClick={() => void invoke()}
            >Run capability</button>
            {run ? (
              <section className="studio-runtime-workspace__result" aria-live="polite">
                <div className="studio-runtime-workspace__result-head">
                  <strong>Run result</strong>
                  <span className={`studio-runtime-workspace__status is-${run.status.toLowerCase()}`}>{studioRuntimeStatusCopy(run.status)}</span>
                </div>
                {run.status === 'FAILED' ? <p className="studio-runtime-workspace__error" role="alert">{runError(run)}</p> : null}
                {run.resultPreview?.textContent ? <pre>{run.resultPreview.textContent}</pre> : null}
                {run.resultPreview?.resultUrl ? <a href={run.resultPreview.resultUrl} target="_blank" rel="noreferrer">View result</a> : null}
                {run.status === 'SUCCEEDED' && expectedKind === 'TEXT' ? (
                  <div className="studio-runtime-workspace__actions">
                    <button type="button" onClick={() => void runtime.adoptRun(node.id, String(run.runId), 'REPLACE').then(() => message.success('Node text replaced')).catch((error) => message.error(canvasErrorMessage(error, 'Failed to apply')))}>Replace text</button>
                    <button type="button" onClick={() => void runtime.adoptRun(node.id, String(run.runId), 'APPEND').then(() => message.success('Appended to node text')).catch((error) => message.error(canvasErrorMessage(error, 'Failed to apply')))}>Append to text</button>
                    <button type="button" onClick={() => void runtime.adoptRun(node.id, String(run.runId), 'CREATE_NODE').then(() => message.success('Text node created')).catch((error) => message.error(canvasErrorMessage(error, 'Failed to apply')))}>New text node</button>
                  </div>
                ) : null}
                {run.status === 'WAITING_INPUT' ? (
                  <div className="studio-runtime-workspace__reply">
                    <input value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="Reply to run question" aria-label="Reply" />
                    <button type="button" className="studio-runtime-workspace__primary" disabled={!answer.trim()} onClick={() => void canvasRuntimeRespond(run.runId, answer, canvasOperationId('runtime_answer')).then((next) => { setRun(next); setAnswer('') }).catch((error) => message.error(canvasErrorMessage(error, 'Reply failed')))}>Reply</button>
                  </div>
                ) : null}
                {!FINAL.has(run.status) ? (
                  <button type="button" className="studio-runtime-workspace__danger" onClick={() => void canvasRuntimeCancel(run.runId).then(setRun).catch((error) => message.error(canvasErrorMessage(error, 'Cancel failed')))}>Cancel run</button>
                ) : null}
              </section>
            ) : null}
            {history.length ? (
              <section className="studio-runtime-workspace__history">
                <strong>Recent runs</strong>
                {history.map((item) => (
                  <button
                    key={String(item.runId)}
                    type="button"
                    onClick={() => void canvasRuntimeRunDetail(item.runId).then(setRun).catch((error) => message.error(canvasErrorMessage(error, 'Failed to read run')))}
                  >{studioRuntimeRunLabel(item)}</button>
                ))}
              </section>
            ) : null}
          </section>
        </div>
      )}
    </div>
  )

  return (
    <StudioCanvasPopover
      trigger="click"
      arrow={false}
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) {
          setPrompt(node.data.prompt || '')
          setView('run')
        }
      }}
      nodePlacement
      getPopupContainer={getStudioComposerPopupContainer}
      classNames={{ root: 'studio-composer-popover studio-composer-popover--canvas studio-runtime-workspace-popover' }}
      styles={{ container: { padding: 0, background: 'transparent' }, content: { padding: 0 } }}
      content={workspace}
    >
      <StudioComposerChip icon={<AppstoreOutlined />} label="Capability" arrow active={open} />
    </StudioCanvasPopover>
  )
}
