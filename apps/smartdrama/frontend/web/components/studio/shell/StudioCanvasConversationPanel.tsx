'use client'
import { createRandomUuid } from '@/utils/clientId'

import { StudioModelTypeTabs } from '@/components/studio/composer/StudioModelTypeTabs'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Button, Modal, message } from 'antd'
import {
  ArrowRightOutlined,
  BulbOutlined,
  CloseOutlined,
  EditOutlined,
  SyncOutlined,
  HistoryOutlined,
  PlusOutlined,
  RobotOutlined,
  SearchOutlined
} from '@ant-design/icons'
import AgentConversationPanel from '@/components/common/agent-conversation/AgentConversationPanel'
import { StudioCanvasEmptyOrbAnchor } from './StudioCanvasEmptyOrb'
import {
  StudioCanvasDropdownPopover,
  type StudioCanvasDropdownItem
} from '@/components/studio/canvas/StudioCanvasDropdownMenu'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'
import { useCanvasSkillCatalog } from '@/hooks/studio/useCanvasSkillCatalog'
import { applyStudioSkillSlashChoice, listStudioSkillSlashChoices, studioSkillSlashQuery } from '@/utils/studio/canvasSkillCatalog'
import { shouldPlayCanvasAgentTypewriter } from '@/utils/studio/canvasAgentTypewriter'
import { useCanvasAgentTypewriter } from './useCanvasAgentTypewriter'
import { StudioCanvasPopover } from '@/components/studio/canvas/StudioCanvasPopover'
import { StudioModelProviderIcon } from '../composer/StudioModelProviderIcon'
import { resolveUserModelProviderLogo } from '@/utils/userModelOption'
import type { UserModelListItem } from '@/types/business-api'
import { StudioCanvasSkillPicker } from './StudioCanvasSkillPicker'
import { StudioCanvasSkillSlashMenu } from './StudioCanvasSkillSlashMenu'
import { StudioComposerChip } from '../composer/StudioComposerChip'
import { StudioCreditSendButton } from '../composer/StudioCreditSendButton'
import type { StudioFreeAgentPanelRenderProps } from './StudioFreeAgentPanel'
import { useStudioUiStore } from '@/stores/studioUi'
import { useStudioModels } from '@/hooks/studio/useStudioCatalog'
import { getStudioComposerPopupContainer } from '@/utils/studio/studioComposerPopupContainer'
import { useCanvasProjectRuntime } from '../free/CanvasProjectRuntimeContext'
import {
  canvasConversationCancel, canvasConversationConfirmPlan, canvasConversationConfirmStep,
  canvasConversationDetail, canvasConversationList, canvasConversationOpen, canvasConversationQuoteMessage,
  canvasConversationSend, canvasConversationUpdatePlan, canvasConversationQuotePlan,
  canvasConversationRequoteMessage, canvasConversationRetryMessage,
  subscribeCanvasConversation,
  type CanvasConversationQuote, type CanvasConversationReference, type CanvasConversationSession,
  type CanvasConversationTurn
} from '@/utils/business/canvasConversation'
import './studio-canvas-conversation.css'
import { muapiPickerKind } from '@/components/model-picker/MuapiModelPicker'

type Starter = {
  id: string
  title: string
  detail: string
  prompt: string
  available: boolean
  icon: ReactNode
  reason?: string
}

function GenerationModeIcon({ auto }: { auto?: boolean }) {
  if (auto) return <SyncOutlined />
  return (
    <svg viewBox="1 3.2 17 17" width="1em" height="1em" fill="none" aria-hidden>
      <path d="M8.2 11.2V6.6a1.4 1.4 0 0 1 2.8 0v4.6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M11 10.6V5.5a1.4 1.4 0 0 1 2.8 0V11" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M13.8 11.2V7.4a1.4 1.4 0 0 1 2.8 0V13.2c0 3.3-2.1 6.1-5.5 6.1h-.7c-2.5 0-4.3-1.3-5.1-3.2L3.8 12.4a1.35 1.35 0 0 1 2.3-1.4L8.2 13" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function CanvasAgentSelect({
  items,
  value,
  label,
  icon,
  ariaLabel,
  iconOnly = false,
  disabled = false,
  title,
  onSelect
}: {
  items: StudioCanvasDropdownItem[]
  value: string
  label: string
  icon: ReactNode
  ariaLabel: string
  iconOnly?: boolean
  disabled?: boolean
  title?: string
  onSelect: (key: string) => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <StudioCanvasDropdownPopover
      items={items}
      activeKey={value}
      onSelect={onSelect}
      open={open}
      onOpenChange={setOpen}
      placement="topLeft"
      ariaLabel={ariaLabel}
      getPopupContainer={getStudioComposerPopupContainer}
      trigger={iconOnly ? (
        <StudioCanvasTooltip title={title || `${ariaLabel}：${label}`} placement="top">
          <StudioComposerChip
            className="canvas-agent-tool-select is-icon-only"
            icon={icon}
            label={label}
            arrow={false}
            active={open}
            disabled={disabled}
            aria-label={`${ariaLabel}, current: ${label}`}
            aria-haspopup="menu"
            aria-expanded={open}
          />
        </StudioCanvasTooltip>
      ) : (
        <StudioComposerChip
          className="canvas-agent-tool-select"
          icon={icon}
          label={label}
          active={open}
          disabled={disabled}
          aria-label={`${ariaLabel}, current: ${label}`}
          aria-haspopup="menu"
          aria-expanded={open}
          title={title}
        />
      )}
    />
  )
}

const MODEL_TABS = [
  ['text', 'Text'],
  ['image', 'Image'],
  ['video', 'Video']
] as const

function CanvasAgentModelSelect({
  lists,
  loading,
  value,
  disabled,
  onSelect
}: {
  lists: Record<(typeof MODEL_TABS)[number][0], UserModelListItem[]>
  loading: Record<(typeof MODEL_TABS)[number][0], boolean>
  value: string
  disabled: boolean
  onSelect: (modelCode: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<(typeof MODEL_TABS)[number][0]>('text')
  const selected = MODEL_TABS.flatMap(([key]) => lists[key]).find((item) => item.modelCode === value)
  const options = lists[tab]
  const tabLoading = loading[tab] && !options.length
  return (
    <StudioCanvasPopover
      open={open}
      onOpenChange={setOpen}
      trigger="click"
      placement="topLeft"
      arrow={false}
      autoAdjustOverflow
      align={{ htmlRegion: 'visible', overflow: { adjustX: true, adjustY: true, shiftX: true, shiftY: true } }}
      getPopupContainer={getStudioComposerPopupContainer}
      classNames={{ root: 'studio-composer-popover studio-composer-popover--canvas studio-canvas-dropdown-popover' }}
      content={(
        <div className="studio-model-menu studio-model-menu--tabbed" role="dialog" aria-label="Choose chat model">
          <StudioModelTypeTabs options={MODEL_TABS.map(([value, label]) => ({ value, label }))} value={tab} onChange={setTab} />
          <div className="studio-model-menu__list studio-canvas-popover-scroll" role="listbox">
            {tabLoading ? <p className="studio-model-menu__state">Loading models…</p> : null}
            {!tabLoading && !options.length ? <p className="studio-model-menu__state">No models available</p> : null}
            {options.map((item) => (
              <button key={item.modelCode} type="button" role="option" aria-selected={item.modelCode === value} className={item.modelCode === value ? 'is-active' : ''} onClick={() => { onSelect(item.modelCode); setOpen(false) }}>
                <i><StudioModelProviderIcon logo={resolveUserModelProviderLogo(item)} name={item.modelName} /></i>
                <span><strong>{item.modelName}</strong><small>{item.providerName || item.modelCode}</small></span>
              </button>
            ))}
          </div>
        </div>
      )}
    >
      <StudioComposerChip
        className="canvas-agent-tool-select"
        icon={selected ? <StudioModelProviderIcon logo={resolveUserModelProviderLogo(selected)} name={selected.modelName} /> : <RobotOutlined />}
        label={selected?.modelName || (loading.text ? 'Loading models' : 'Choose model')}
        active={open}
        disabled={disabled}
        aria-label={`Choose chat model, current: ${selected?.modelName || 'none'}`}
        aria-haspopup="dialog"
        aria-expanded={open}
      />
    </StudioCanvasPopover>
  )
}

const failure = (error: unknown) => message.error(error instanceof Error ? error.message : 'Action failed, try later')
const quoteCredits = (value: number | null | undefined) =>
  Number(value ?? 0).toFixed(6).replace(/0+$/, '').replace(/\.$/, '')

export function StudioCanvasConversationPanel({
  onClose,
  initialSessionId,
  onStartNew,
  headerProps,
  headerActions: panelHeaderActions
}: { onClose: () => void; initialSessionId?: string; onStartNew?: () => void } & StudioFreeAgentPanelRenderProps) {
  const runtime = useCanvasProjectRuntime()
  const nodes = useStudioUiStore((state) => state.nodes)
  const contextIds = useStudioUiStore((state) => state.chatContextNodeIds)
  const selectNodes = useStudioUiStore((state) => state.selectNodes)
  const [session, setSession] = useState<CanvasConversationSession | null>(null)
  const [sessions, setSessions] = useState<Array<{ sessionId: string; title: string }>>([])
  const [chat, setChat] = useState('')
  const [preferredModelCode, setModelCode] = useState('')
  const [mode, setMode] = useState<'MANUAL' | 'AUTO'>('MANUAL')
  const [selectedSkillCode, setSelectedSkillCode] = useState('')
  const [slashCursor, setSlashCursor] = useState(0)
  const [slashIndex, setSlashIndex] = useState(0)
  const [slashDismissed, setSlashDismissed] = useState(false)
  const [composerSheen, setComposerSheen] = useState(false)
  const [composerIntroDone, setComposerIntroDone] = useState(false)
  const [composerFocused, setComposerFocused] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)
  const skillCatalog = useCanvasSkillCatalog()
  const chatRef = useRef<HTMLTextAreaElement>(null)
  const composerSheenTimer = useRef<number | null>(null)
  const playComposerSheen = useCallback(() => {
    if (composerSheenTimer.current !== null) window.clearTimeout(composerSheenTimer.current)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setComposerSheen(false)
      setComposerIntroDone(true)
      return
    }
    setComposerIntroDone(false)
    setComposerSheen(false)
    window.requestAnimationFrame(() => {
      setComposerSheen(true)
      composerSheenTimer.current = window.setTimeout(() => {
        setComposerSheen(false)
        setComposerIntroDone(true)
      }, 3000)
    })
  }, [])
  const [quotedRequest, setQuote] = useState<{ key: string; value: CanvasConversationQuote } | null>(null)
  const [quoteError, setQuoteError] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [planDraft, setPlanDraft] = useState<{ key: string; prompt: string; model: string } | null>(null)
  const [diagnostic, setDiagnostic] = useState('')
  const [sessionMenuOpen, setSessionMenuOpen] = useState(false)
  const [referenceRevision, setReferenceRevision] = useState(0)
  const requestKey = useRef<string | null>(null)
  const syncedResultId = useRef<string | null>(null)
  const workspaceId = runtime?.project?.workspace.workspaceId ? String(runtime.project.workspace.workspaceId) : ''
  const refreshWorkspace = runtime?.refreshWorkspace
  const { data: models, loading: modelLoading } = useStudioModels('text', { canvas: true, enabled: Boolean(workspaceId) })
  const { data: imageModels, loading: imageModelLoading } = useStudioModels('image', { canvas: true, enabled: Boolean(workspaceId) })
  const { data: videoModels, loading: videoModelLoading } = useStudioModels('video', { canvas: true, enabled: Boolean(workspaceId) })
  const modelCode = preferredModelCode || models[0]?.modelCode || ''
  const latest = session?.turns.at(-1)
  const planKey = latest ? `${latest.id}:${latest.planVersion}` : ''
  const planPrompt = planDraft?.key === planKey ? planDraft.prompt : latest?.planPrompt || ''
  const planModel = planDraft?.key === planKey ? planDraft.model : latest?.planModel || ''

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReducedMotion(media.matches)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    playComposerSheen()
    return () => { if (composerSheenTimer.current !== null) window.clearTimeout(composerSheenTimer.current) }
  }, [playComposerSheen])

  useEffect(() => {
    queueMicrotask(() => { setMode('MANUAL'); setSelectedSkillCode('') })
    if (!workspaceId) {
      queueMicrotask(() => { setSession(null); setSessions([]) })
      return
    }
    let alive = true
    Promise.resolve().then(() => { if (alive) setLoading(true); return canvasConversationList(workspaceId) }).then(async (list) => {
      if (!alive) return
      setSessions(list.items)
      const current = initialSessionId ? list.items.find((item) => item.sessionId === initialSessionId) : list.items[0]
      if (initialSessionId && !current) throw new Error('Past session unreadable, choose again')
      const detail = current ? await canvasConversationDetail(current.sessionId, workspaceId) : await canvasConversationOpen(workspaceId)
      if (alive && !current) setSessions([{ sessionId: detail.sessionId, title: detail.title }])
      if (alive) setSession(detail)
    }).catch(failure).finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [workspaceId, initialSessionId])

  useEffect(() => {
    if (!session?.sessionId) return
    const stop = subscribeCanvasConversation(session.sessionId, workspaceId, (next) => {
      setSession(next)
      setSessions((current) => current.map((item) => item.sessionId === next.sessionId && item.title !== next.title
        ? { ...item, title: next.title } : item))
      const resultId = next.turns.at(-1)?.resultNodeId
      if (resultId && resultId !== syncedResultId.current) {
        syncedResultId.current = resultId
        void refreshWorkspace?.().catch(failure)
      }
    })
    return stop
  }, [session?.sessionId, workspaceId, refreshWorkspace])

  const referencedNodes = useMemo(() => nodes.filter((node) => contextIds.includes(node.id)), [nodes, contextIds])
  const references = useMemo<CanvasConversationReference[]>(() => {
    void referenceRevision // Re-read authoritative node versions after saveNow updates the baseline ref.
    return referencedNodes.flatMap((node) => {
      const version = runtime?.getNodeVersion(node.id)
      return node.data.kind === 'text' && node.data.documentContent?.trim() && version
        ? [{ objectId: node.id, expectedVersion: version }]
        : []
    })
  }, [referencedNodes, runtime, referenceRevision])
  const supportedReferencedNodes = useMemo(() => {
    const supportedIds = new Set(references.map((reference) => reference.objectId))
    return referencedNodes.filter((node) => supportedIds.has(node.id))
  }, [referencedNodes, references])
  const refKey = references.map((ref) => `${ref.objectId}:${ref.expectedVersion}`).join('|')
  const quoteKey = `${session?.sessionId || ''}:${chat.trim()}:${modelCode}:${refKey}`
  const quote = quotedRequest?.key === quoteKey ? quotedRequest.value : null

  useEffect(() => {
    if (!session?.sessionId || !chat.trim() || !modelCode || !runtime?.canEdit) return
    let alive = true
    const timer = window.setTimeout(() => {
      void canvasConversationQuoteMessage({ workspaceId, sessionId: session.sessionId, prompt: chat.trim(), modelCode, references })
        .then((value) => { if (alive) { setQuote({ key: quoteKey, value }); setQuoteError('') } })
        .catch((error: unknown) => { if (alive) { setQuote(null); setQuoteError(error instanceof Error ? error.message : 'Quote failed, try later') } })
    }, 450)
    return () => { alive = false; window.clearTimeout(timer) }
  }, [session?.sessionId, workspaceId, chat, modelCode, references, quoteKey, runtime?.canEdit])

  const canText = Boolean(workspaceId && runtime?.canEdit && runtime?.canMutate && models.length)
  const canStartTurn = canText && (!latest || ['DONE', 'FAILED', 'CANCELLED'].includes(latest.status))
  const starters: Starter[] = [
    { id: 'story', title: 'Shots from one line', detail: 'Turn an idea into editable shot storyboards', prompt: 'Break this idea into 6 shots, with picture, action, camera and duration for each: ', available: canText, icon: <BulbOutlined />, reason: !workspaceId ? 'Save as a project canvas first' : !runtime?.canEdit ? 'No edit permission' : 'No chat models' },
    ...(references.length > 0 ? [{
      id: 'continue',
      title: 'Keep creating from this canvas',
      detail: 'Improve with the selected text',
      prompt: 'Continue breaking down shots from the current canvas: ',
      available: canText,
      icon: <EditOutlined />,
      reason: 'Capability unavailable'
    }] : [])
  ]

  const ensureSession = async () => {
    if (session) return session
    if (!workspaceId) throw new Error('Save the project canvas first')
    const opened = await canvasConversationOpen(workspaceId)
    setSession(opened)
    setSessions((current) => [{ sessionId: opened.sessionId, title: opened.title }, ...current])
    return opened
  }

  const submit = async () => {
    const prompt = chat.trim()
    if (!prompt || !modelCode || busy || !canStartTurn) return
    if (selectedSkillCode) { message.info('Canvas chat doesn\'t run Skills yet; switch to general creation'); return }
    setBusy(true)
    try {
      await runtime?.saveNow()
      const opened = await ensureSession()
      const savedReferences = referencedNodes.flatMap((node) => {
        const version = runtime?.getNodeVersion(node.id)
        return node.data.kind === 'text' && node.data.documentContent?.trim() && version
          ? [{ objectId: node.id, expectedVersion: version }] : []
      })
      const savedRefKey = savedReferences.map((ref) => `${ref.objectId}:${ref.expectedVersion}`).join('|')
      const savedQuoteKey = `${opened.sessionId}:${prompt}:${modelCode}:${savedRefKey}`
      const freshQuote = await canvasConversationQuoteMessage({ workspaceId, sessionId: opened.sessionId, prompt, modelCode, references: savedReferences })
      if (!quote || savedQuoteKey !== quoteKey || Number(quote.preHoldCredits) !== Number(freshQuote.preHoldCredits)) {
        if (savedRefKey !== refKey) setReferenceRevision((value) => value + 1)
        setQuote({ key: savedQuoteKey, value: freshQuote })
        message.info('Quote updated; send again to authorize this chat\'s credits')
        return
      }
      const key = requestKey.current ?? createRandomUuid()
      requestKey.current = key
      const next = await canvasConversationSend({ workspaceId, sessionId: opened.sessionId, prompt, modelCode, references: savedReferences, clientRequestId: key, authorizedCredits: Number(freshQuote.preHoldCredits) })
      requestKey.current = null
      setSession(next)
      setChat('')
      setQuote(null)
      setDiagnostic('')
    } catch (error) { failure(error) }
    finally { setBusy(false) }
  }

  const savePlan = async () => {
    if (!session || !latest || busy) return
    setBusy(true)
    try { setSession(await canvasConversationUpdatePlan({ workspaceId, sessionId: session.sessionId, planVersion: latest.planVersion, prompt: planPrompt.trim(), modelCode: planModel })); setPlanDraft(null) }
    catch (error) { failure(error) }
    finally { setBusy(false) }
  }

  const confirmPlan = async () => {
    if (!session || !latest) return
    if (planPrompt.trim() !== latest.planPrompt || planModel !== latest.planModel) { message.info('Save plan changes first'); return }
    let quoted: CanvasConversationQuote
    try { quoted = await canvasConversationQuotePlan(session.sessionId, workspaceId) }
    catch (error) { failure(error); return }
    const quote = Number(quoted.preHoldCredits)
    Modal.confirm({
      title: mode === 'AUTO' ? 'Confirm auto-generation budget' : 'Confirm creative plan',
      content: mode === 'AUTO' ? `Authorize up to ${quoteCredits(quote)} credits this round. The server runs only within it.` : `This plan is estimated at ${quoteCredits(quote)} credits; each charged task still asks for confirmation.`,
      okText: 'Confirm plan', cancelText: 'Back to edit',
      onOk: async () => {
        try {
          setSession(await canvasConversationConfirmPlan({ workspaceId, sessionId: session.sessionId, planVersion: latest.planVersion, mode, quotedCredits: quote, budgetCap: quote }))
        } catch (error) { failure(error); throw error }
      }
    })
  }

  const confirmStep = () => {
    if (!session || !latest) return
    Modal.confirm({
      title: 'Confirm this generation task',
      content: `${latest.planModel} will generate a text storyboard from this input, estimated ${quoteCredits(latest.planQuote)} credits.`,
      okText: 'Confirm and generate', cancelText: 'Don\'t generate yet',
      onOk: async () => {
        try {
          setSession(await canvasConversationConfirmStep({ workspaceId, sessionId: session.sessionId, planVersion: latest.planVersion, quotedCredits: Number(latest.planQuote ?? 0) }))
        } catch (error) { failure(error); throw error }
      }
    })
  }

  const retryChat = async () => {
    if (!session || !latest || latest.status !== 'PAUSED_CHAT' || busy) return
    setBusy(true)
    try {
      const quoted = await canvasConversationRequoteMessage(session.sessionId, workspaceId)
      Modal.confirm({
        title: 'Reauthorize this chat',
        content: `Current chat model estimate ${quoteCredits(quoted.preHoldCredits)} credits. Confirm to submit.`,
        okText: 'Confirm and continue', cancelText: 'Not now',
        onOk: async () => {
          try {
            setSession(await canvasConversationRetryMessage({
              workspaceId, sessionId: session.sessionId, authorizedCredits: Number(quoted.preHoldCredits)
            }))
            requestKey.current = null
            setChat('')
            setQuote(null)
          } catch (error) { failure(error); throw error }
        }
      })
    } catch (error) { failure(error) }
    finally { setBusy(false) }
  }

  const cancelTurn = async () => {
    if (!session) return
    try {
      setSession(await canvasConversationCancel(session.sessionId, workspaceId))
      requestKey.current = null
    } catch (error) { failure(error) }
  }

  const locateResult = async (nodeId: string | null | undefined) => {
    if (!nodeId) return
    try {
      await refreshWorkspace?.()
      selectNodes([nodeId])
      window.requestAnimationFrame(() => window.dispatchEvent(new CustomEvent('studio:focus-node', { detail: { nodeId } })))
    } catch (error) { failure(error) }
  }

  const diagnose = () => {
    const count = nodes.length
    const blank = nodes.filter((node) => node.data.kind === 'text' ? !node.data.documentContent?.trim() : node.data.kind === 'image' || node.data.kind === 'video' ? !node.data.mediaUrl : false).length
    setDiagnostic(`The canvas has ${count} nodes; ${blank} image, video or text nodes are empty. Fill assets first, then start with "Shots from one line". This check calls no model and is free.`)
  }

  const turnCard = (turn: CanvasConversationTurn) => <div key={turn.id} className="canvas-agent-turn">
    <div className="canvas-agent-turn__user"><small>Me</small><p>{turn.prompt}</p></div>
    <div className="canvas-agent-turn__reply"><small>Canvas assistant</small><p>{turn.replyText || (turn.status.startsWith('CHAT_') ? turn.chatTaskStatus === 'QUEUED' ? 'Chat task queued…' : 'Understanding the goal…' : turn.errorMessage || '')}</p></div>
    {turn.status === 'PLAN_READY' || turn.status === 'AWAITING_STEP' || turn.status.startsWith('ACTION_') || turn.status === 'PAUSED_RESULT' || turn.status === 'DONE' ? <section className="canvas-agent-plan">
      <strong>Creative plan · version {turn.planVersion}  </strong>
      {turn.references?.length ? <div className="canvas-agent-plan__meta">Source node: {turn.references.map((ref) => ref.objectId).join('、')}</div> : <div className="canvas-agent-plan__meta">Source: this text description</div>}
      <label>Task input<textarea value={turn.id === latest?.id ? planPrompt : turn.planPrompt || ''} disabled={turn.status !== 'PLAN_READY' || busy} onChange={(event) => setPlanDraft({ key: planKey, prompt: event.target.value, model: planModel })} /></label>
      {muapiPickerKind(models.map((model) => model.modelCode)) ? <div>Model <StudioCanvasDropdownPopover ariaLabel="Plan model" activeKey={turn.id === latest?.id ? planModel : turn.planModel || ''}
        items={turn.status !== 'PLAN_READY' || busy ? [] : models.map((model) => ({ key: model.modelCode, label: model.modelName }))}
        onSelect={(model) => setPlanDraft({ key: planKey, prompt: planPrompt, model })}
        trigger={<Button size="small" disabled={turn.status !== 'PLAN_READY' || busy}>{models.find((model) => model.modelCode === (turn.id === latest?.id ? planModel : turn.planModel))?.modelName || 'Choose model'}</Button>} /></div>
      : <label>Model<select value={turn.id === latest?.id ? planModel : turn.planModel || ''} disabled={turn.status !== 'PLAN_READY' || busy} onChange={(event) => setPlanDraft({ key: planKey, prompt: planPrompt, model: event.target.value })}>{models.map((model) => <option key={model.modelCode} value={model.modelCode}>{model.modelName}</option>)}</select></label>}
      <div className="canvas-agent-plan__meta">Text storyboard node · single task</div>
      {turn.errorMessage ? <div role="alert" className="canvas-agent-turn__error">{turn.errorMessage}</div> : null}
      {turn.status === 'PLAN_READY' && turn.id === latest?.id ? <div className="canvas-agent-plan__actions"><Button size="small" onClick={() => void savePlan()} disabled={busy || !planPrompt.trim()}>Save changes</Button><Button size="small" type="primary" onClick={() => void confirmPlan()}>Confirm plan</Button></div> : null}
      {turn.status === 'AWAITING_STEP' && turn.id === latest?.id ? <Button size="small" type="primary" onClick={confirmStep}>Confirm this task</Button> : null}
      {['ACTION_SUBMITTING', 'ACTION_RUNNING', 'PAUSED_RESULT'].includes(turn.status) ? <div role="status">{turn.status === 'PAUSED_RESULT' ? 'Result pending write to canvas, restoring…' : turn.actionTaskStatus === 'QUEUED' ? 'Storyboard task queued…' : 'Submitted, generating storyboard…'}</div> : null}
      {turn.status === 'DONE' ? <button type="button" className="canvas-agent-plan__result" onClick={() => void locateResult(turn.resultNodeId)}>Storyboard written to canvas · locate node ↗</button> : null}
    </section> : null}
    {['FAILED', 'PAUSED', 'PAUSED_CHAT', 'CANCELLED'].includes(turn.status) ? <div role="alert" className="canvas-agent-turn__error">{turn.errorMessage || 'Task stopped'}{turn.status === 'PAUSED' && turn.id === latest?.id ? <Button size="small" onClick={() => void confirmPlan()}>Requote and authorize</Button> : null}{turn.status === 'PAUSED_CHAT' && turn.id === latest?.id ? <Button size="small" onClick={() => void retryChat()}>Requote and continue chat</Button> : null}</div> : null}
  </div>

  const slashToken = studioSkillSlashQuery(chat, slashCursor)
  const slashChoices = slashToken ? listStudioSkillSlashChoices(skillCatalog.items, skillCatalog.favorites, slashToken.query) : []
  const slashActive = Math.min(slashIndex, Math.max(slashChoices.length - 1, 0))
  const composerEnabled = Boolean(workspaceId) && !busy
  const typewriterActive = shouldPlayCanvasAgentTypewriter({
    introDone: composerIntroDone,
    value: chat,
    focused: composerFocused,
    enabled: composerEnabled,
    reducedMotion
  })
  const typewriterText = useCanvasAgentTypewriter(typewriterActive)
  const composerPlaceholder = workspaceId ? 'Describe your idea, type / to choose a Skill, press Enter to send' : 'Save the project canvas to start a real chat'
  const applySlashChoice = (item: { code: string }) => {
    if (!slashToken) return
    const next = applyStudioSkillSlashChoice(chat, slashToken)
    const cursor = Math.min(slashToken.start, next.length)
    setChat(next)
    setSelectedSkillCode(item.code)
    setSlashIndex(0)
    setSlashDismissed(true)
    setSlashCursor(cursor)
    setQuoteError('')
    requestKey.current = null
    requestAnimationFrame(() => {
      const field = chatRef.current
      if (!field) return
      field.focus()
      field.setSelectionRange(cursor, cursor)
    })
  }

  return <AgentConversationPanel
    className="canvas-agent-panel"
    title="Canvas assistant" updateToken={`${session?.sessionId}:${latest?.id}:${latest?.status}`}
    scopeKey={session?.sessionId || 'new'} orbMode={latest && ['CHAT_RUNNING', 'ACTION_RUNNING'].includes(latest.status) ? 'thinking' : 'listening'}
    showBrandOrb={false}
    headerProps={headerProps}
    headerActions={<div className="canvas-agent-header">
      <StudioCanvasDropdownPopover
        items={sessions.map((item) => ({ key: item.sessionId, label: item.title, icon: <HistoryOutlined /> }))}
        activeKey={session?.sessionId}
        onSelect={(sessionId) => {
          setLoading(true)
          setQuoteError('')
          void canvasConversationDetail(sessionId, workspaceId).then(setSession).catch(failure).finally(() => setLoading(false))
        }}
        open={sessionMenuOpen}
        onOpenChange={setSessionMenuOpen}
        placement="bottomRight"
        ariaLabel="Choose past chat"
        getPopupContainer={getStudioComposerPopupContainer}
        trigger={(
          <StudioCanvasTooltip title="Chat history" placement="bottomRight">
            <button
              type="button"
              className="canvas-agent-header__action"
              aria-label="Chat history"
              aria-haspopup="menu"
              aria-expanded={sessionMenuOpen}
              disabled={!sessions.length}
            >
              <HistoryOutlined />
            </button>
          </StudioCanvasTooltip>
        )}
      />
      <StudioCanvasTooltip title="New chat" placement="bottomRight">
        <button type="button" className="canvas-agent-header__action" aria-label="New chat" onClick={() => {
          if (busy) return
          if (onStartNew) { onStartNew(); return }
          if (!workspaceId) return
          setLoading(true)
          void canvasConversationOpen(workspaceId).then((opened) => {
            setSession(opened)
            setSessions((current) => [{ sessionId: opened.sessionId, title: opened.title }, ...current])
            setChat('')
            setQuote(null)
            setQuoteError('')
            setMode('MANUAL')
            playComposerSheen()
          }).catch(failure).finally(() => setLoading(false))
        }}><PlusOutlined /></button>
      </StudioCanvasTooltip>
      {panelHeaderActions}
      <StudioCanvasTooltip title="Close chat" placement="bottomRight">
        <button type="button" className="canvas-agent-header__action" aria-label="Close chat" onClick={onClose}>
          <CloseOutlined />
        </button>
      </StudioCanvasTooltip>
    </div>}
    initialLoading={loading}
    emptySlot={!session?.turns.length ? <div className="canvas-agent-empty">
      <div className="canvas-agent-empty__intro">
        <StudioCanvasEmptyOrbAnchor />
        <div className="canvas-agent-empty__headline">{references.length ? 'Keep improving this canvas' : 'What do you want to create today?'}</div>
        <p>{references.length ? 'Usable text nodes brought in; or start from a new idea.' : 'Describe your idea, or pick a starting point.'}</p>
      </div>
      <section className="canvas-agent-empty__actions" aria-label="Starting points">
        <div className="canvas-agent-empty__section-title">Starting points</div>
        <div className="canvas-agent-starters">{starters.map((starter) => <button
        key={starter.id}
        type="button"
        className={`canvas-agent-starter is-${starter.id}`}
        disabled={!starter.available}
        title={starter.reason}
        onClick={() => { setChat(starter.prompt); setDiagnostic('') }}
      >
        <span className="canvas-agent-starter__icon" aria-hidden>{starter.icon}</span>
        <span className="canvas-agent-starter__copy"><strong>{starter.title}</strong><small>{starter.available ? starter.detail : starter.reason}</small></span>
        <ArrowRightOutlined className="canvas-agent-starter__arrow" aria-hidden />
      </button>)}</div>
        <button type="button" className="canvas-agent-diagnostic" onClick={diagnose}>
          <span className="canvas-agent-starter__icon" aria-hidden><SearchOutlined /></span>
          <span className="canvas-agent-starter__copy"><strong>Check this canvas</strong><small>Find missing content without calling a model</small></span>
          <ArrowRightOutlined className="canvas-agent-starter__arrow" aria-hidden />
        </button>
      </section>
      {diagnostic ? <p className="canvas-agent-empty__diagnostic" role="status">{diagnostic}</p> : null}
    </div> : null}
    composer={<div className={`canvas-agent-composer${composerSheen ? ' is-awakening' : ''}${typewriterActive ? ' is-typewriting' : ''}`} onMouseDown={(event) => {
      const target = event.target as HTMLElement
      if (target.closest('button, textarea, input, a, select')) return
      chatRef.current?.focus()
    }}>
      {composerSheen ? <span className="canvas-agent-composer__glow" aria-hidden>
        <span className="canvas-agent-composer__glow-halo" />
        <span className="canvas-agent-composer__glow-aura" />
        <span className="canvas-agent-composer__glow-shine" />
        <span className="canvas-agent-composer__glow-ring" />
      </span> : null}
      {slashToken && !slashDismissed && canStartTurn && !busy ? <StudioCanvasSkillSlashMenu query={slashToken.query} items={slashChoices} activeIndex={slashActive} onHover={setSlashIndex} onSelect={applySlashChoice} /> : null}
      {supportedReferencedNodes.length ? <div className="canvas-agent-composer__refs" aria-label="Referenced nodes">
        {supportedReferencedNodes.map((node) => <span key={node.id}>{node.data.title}</span>)}
      </div> : null}
      <div className="canvas-agent-composer__field">
        {typewriterActive ? <span className="canvas-agent-composer__typewriter" aria-hidden="true">{typewriterText}<i /></span> : null}
        <textarea ref={chatRef} value={chat} rows={3} placeholder={composerPlaceholder} disabled={!composerEnabled} onFocus={() => setComposerFocused(true)} onBlur={() => setComposerFocused(false)} onChange={(event) => { setChat(event.target.value); setSlashCursor(event.target.selectionStart ?? event.target.value.length); setSlashIndex(0); setSlashDismissed(false); setQuoteError(''); requestKey.current = null }} onClick={(event) => setSlashCursor(event.currentTarget.selectionStart ?? 0)} onKeyUp={(event) => setSlashCursor(event.currentTarget.selectionStart ?? 0)} onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return
        if (slashToken && !slashDismissed && slashChoices.length) {
          if (event.key === 'ArrowDown') { event.preventDefault(); setSlashIndex((index) => (index + 1) % slashChoices.length); return }
          if (event.key === 'ArrowUp') { event.preventDefault(); setSlashIndex((index) => (index - 1 + slashChoices.length) % slashChoices.length); return }
          if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); applySlashChoice(slashChoices[slashActive]); return }
          if (event.key === 'Escape') { event.preventDefault(); setSlashDismissed(true); return }
        }
        if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void submit() }
      }} />
      </div>
      <div className="canvas-agent-composer__toolbar">
        <div className="canvas-agent-composer__tools">
          <CanvasAgentModelSelect
            lists={{ text: models, image: imageModels, video: videoModels }}
            loading={{ text: modelLoading, image: imageModelLoading, video: videoModelLoading }}
            value={modelCode}
            disabled={!workspaceId || busy}
            onSelect={setModelCode}
          />
          <StudioCanvasSkillPicker selectedCode={selectedSkillCode} defaultModelCode={modelCode} catalog={skillCatalog} onSelect={setSelectedSkillCode} />
          <CanvasAgentSelect
            items={[
              { key: 'MANUAL', label: 'Manual generate', description: 'Ask before each generation, run after confirmation', icon: <GenerationModeIcon /> },
              { key: 'AUTO', label: 'Auto generate', description: 'Run directly within authorized quota and spend credits', icon: <GenerationModeIcon auto /> }
            ]}
            value={mode}
            label={mode === 'AUTO' ? 'Auto generate' : 'Manual generate'}
            icon={mode === 'AUTO' ? <GenerationModeIcon auto /> : <GenerationModeIcon />}
            ariaLabel="Choose generation mode"
            iconOnly
            title={`生成模式 · ${mode === 'AUTO' ? 'Auto generate' : 'Manual generate'}`}
            disabled={busy || Boolean(latest && !['PLAN_READY', 'DONE', 'FAILED', 'CANCELLED'].includes(latest.status))}
            onSelect={(key) => setMode(key as 'MANUAL' | 'AUTO')}
          />
        </div>
        <StudioCreditSendButton
          className="canvas-agent-composer__send-button"
          credits={Number(quote?.preHoldCredits ?? 0)}
          showCredits={false}
          authoritative
          hasContent={Boolean(chat.trim())}
          mode="agent"
          loading={busy}
          disabled={!canStartTurn || !quote || busy || Boolean(selectedSkillCode)}
          disabledReason={selectedSkillCode ? 'Canvas chat doesn\'t run Skills yet; switch to general creation' : quoteError || (!quote && chat.trim() ? 'Preparing to send' : '')}
          onSend={() => void submit()}
        />
      </div>
      {quoteError ? <div className="canvas-agent-composer__error" role="alert">{quoteError}</div> : null}
      <span className="sr-only" aria-live="polite">{quoteError || (chat.trim() && !quote ? 'Preparing to send' : '')}</span>
      {latest && ['CHAT_RUNNING', 'ACTION_RUNNING', 'AWAITING_STEP', 'PAUSED_CHAT', 'PAUSED'].includes(latest.status) ? <button type="button" className="canvas-agent-cancel" onClick={() => void cancelTurn()}>Cancel this round</button> : null}
    </div>}
  >{session?.turns.map(turnCard)}</AgentConversationPanel>
}
