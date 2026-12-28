'use client'

/* eslint-disable @next/next/no-img-element -- 画布结果为服务端动态媒体地址，需直接支持图片和视频预览。 */

import {
  AppstoreOutlined,
  CheckOutlined,
  CloseOutlined,
  CopyOutlined,
  DeleteOutlined,
  HistoryOutlined,
  LinkOutlined,
  ReloadOutlined,
  SettingOutlined,
  UserAddOutlined,
  TeamOutlined,
  ThunderboltOutlined
} from '@ant-design/icons'
import { Button, ConfigProvider, Empty, InputNumber, Modal, Pagination, Select, Space, Spin, Switch, Tag, message } from 'antd'
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useRouter } from 'next/navigation'
import type { CanvasApplication, CanvasDraft, CanvasInvite, CanvasMember, CanvasProjectSetting, CanvasShare, CanvasTaskHistory } from '@/types/canvas-api'
import type { CanvasProjectWorkspaceRuntime } from '@/hooks/studio/useCanvasProjectWorkspace'
import { useStudioUiStore } from '@/stores/studioUi'
import {
  canvasApplicationList,
  canvasApplicationReview,
  canvasInviteCreate,
  canvasInviteList,
  canvasInviteRevoke,
  canvasMemberExit,
  canvasMemberList,
  canvasMemberRemove,
  canvasMemberRole,
  canvasProjectSettingList,
  canvasProjectSettingUpdate,
  canvasShareCreate,
  canvasShareList,
  canvasShareRevoke,
  canvasShareUpdate
} from '@/utils/business/canvas'
import { withAppBasePath } from '@/utils/appBasePath'
import { apiErrorMessage } from '@/utils/apiError'
import { canvasAccessUncertaintyStore, createCanvasAccessLinkSafely, type CanvasAccessUncertainty } from '@/utils/canvas/canvasAccessCreation'
import './canvas-project-panel.css'

type PanelTab = 'members' | 'node' | 'history' | 'limits' | 'access' | 'shares' | 'settings'

const CAPACITY_LABELS: Record<string, string> = {
  maxProjectsPerOwner: 'Canvas limit',
  maxNodesPerWorkspace: 'Nodes per canvas',
  maxMembersPerProject: 'Project members',
  maxOnlineEditors: 'Concurrent editors'
}

const ACCESS_STATUS_LABELS: Record<CanvasInvite['status'] | CanvasShare['status'], string> = {
  ACTIVE: 'Active',
  REVOKED: 'Revoked',
  EXPIRED: 'Expired'
}

function dateText(value?: string | null): string {
  if (!value) return '--'
  const date = new Date(value.replace(/-/g, '/'))
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-US', { hour12: false })
}

function collaborationStatusText(runtime: CanvasProjectWorkspaceRuntime): string {
  if (runtime.collaborationStatus === 'connected') return 'Live collaboration connected'
  if (runtime.collaborationStatus === 'reconnecting') return 'Reconnecting'
  if (runtime.collaborationStatus === 'paused') return 'Collaboration paused'
  if (runtime.collaborationStatus === 'connecting') return 'Connecting'
  return 'Collaboration not connected'
}

async function writeClipboardText(value: string) {
  try {
    await navigator.clipboard.writeText(value)
  } catch {
    const input = document.createElement('textarea')
    input.value = value
    input.style.position = 'fixed'
    input.style.opacity = '0'
    const copyHost = document.querySelector('dialog.canvas-project-panel[open]') || document.body
    copyHost.appendChild(input)
    input.select()
    const copied = document.execCommand('copy')
    input.remove()
    if (!copied) throw new Error('Copy failed')
  }
}

async function copySecretLink(kind: 'invite' | 'share', token: string, feedback: { success: (text: string) => unknown; error: (text: string) => unknown }) {
  const path = kind === 'invite' ? '/canvas/invite' : '/canvas/share'
  const link = `${window.location.origin}${withAppBasePath(path)}#token=${encodeURIComponent(token)}`
  try {
    await writeClipboardText(link)
    feedback.success(kind === 'invite' ? 'Invite link copied' : 'Share link copied')
  } catch {
    feedback.error('Copy failed, please try again later')
  }
}

function NumberWithUnit({
  min,
  max,
  value,
  unit,
  onChange
}: {
  min: number
  max: number
  value: number
  unit: string
  onChange: (value: number) => void
}) {
  return (
    <Space.Compact>
      <InputNumber min={min} max={max} value={value} onChange={(next) => onChange(Number(next) || min)} />
      <Button disabled tabIndex={-1}>{unit}</Button>
    </Space.Compact>
  )
}

export function CanvasProjectPanel({
  runtime,
  open: controlledOpen,
  showTrigger = true,
  onOpenChange,
  returnFocusRef
}: {
  runtime: CanvasProjectWorkspaceRuntime
  open?: boolean
  showTrigger?: boolean
  onOpenChange?: (open: boolean) => void
  returnFocusRef?: RefObject<HTMLElement | null>
}) {
  const router = useRouter()
  const projectId = runtime.project ? String(runtime.project.projectId) : ''
  const dialogRef = useRef<HTMLDialogElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [panelMessage, messageContextHolder] = message.useMessage({ getContainer: () => dialogRef.current || document.body })
  const panelMessageRef = useRef(panelMessage)
  useEffect(() => { panelMessageRef.current = panelMessage }, [panelMessage])
  const [internalOpen, setInternalOpen] = useState(false)
  const open = controlledOpen ?? internalOpen
  const [tab, setTab] = useState<PanelTab>('members')
  const [loading, setLoading] = useState(false)
  const [members, setMembers] = useState<CanvasMember[]>([])
  const [membersLoaded, setMembersLoaded] = useState(false)
  const [invites, setInvites] = useState<CanvasInvite[]>([])
  const [applications, setApplications] = useState<CanvasApplication[]>([])
  const [applicationsLoaded, setApplicationsLoaded] = useState(false)
  const [shares, setShares] = useState<CanvasShare[]>([])
  const [sharesLoaded, setSharesLoaded] = useState(false)
  const [settings, setSettings] = useState<CanvasProjectSetting[]>([])
  const [inviteRole, setInviteRole] = useState<'EDITOR' | 'VIEWER'>('EDITOR')
  const [inviteDays, setInviteDays] = useState(7)
  const [inviteUses, setInviteUses] = useState(10)
  const [newInviteToken, setNewInviteToken] = useState('')
  const [newShareToken, setNewShareToken] = useState('')
  const [uncertainInviteState, setUncertainInviteState] = useState<{ projectId: string; value: CanvasAccessUncertainty | null } | null>(null)
  const [uncertainShareState, setUncertainShareState] = useState<{ projectId: string; value: CanvasAccessUncertainty | null } | null>(null)
  const [shareDays, setShareDays] = useState(7)
  const [history, setHistory] = useState<CanvasTaskHistory | null>(null)
  const [historyPage, setHistoryPage] = useState(1)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [drafts, setDrafts] = useState<CanvasDraft[]>([])
  const [draftLoading, setDraftLoading] = useState(false)
  const [transferBusyId, setTransferBusyId] = useState('')
  const [transferredIds, setTransferredIds] = useState<string[]>([])
  const [pendingMutation, setPendingMutation] = useState('')
  const mutationRef = useRef('')
  const activeNodeId = useStudioUiStore((state) => state.activeNodeId)
  const selectedNodeIds = useStudioUiStore((state) => state.selectedNodeIds)
  const activeNode = useStudioUiStore((state) => state.nodes.find((item) => item.id === state.activeNodeId))
  const project = runtime.project
  const uncertainInvite = uncertainInviteState?.projectId === projectId
    ? uncertainInviteState.value : canvasAccessUncertaintyStore.read(projectId, 'invite')
  const uncertainShare = uncertainShareState?.projectId === projectId
    ? uncertainShareState.value : canvasAccessUncertaintyStore.read(projectId, 'share')
  const setUncertainInvite = (value: CanvasAccessUncertainty | null) => {
    if (value) canvasAccessUncertaintyStore.write(projectId, 'invite', value)
    else canvasAccessUncertaintyStore.clear(projectId, 'invite')
    setUncertainInviteState({ projectId, value })
  }
  const setUncertainShare = (value: CanvasAccessUncertainty | null) => {
    if (value) canvasAccessUncertaintyStore.write(projectId, 'share', value)
    else canvasAccessUncertaintyStore.clear(projectId, 'share')
    setUncertainShareState({ projectId, value })
  }
  const owner = runtime.role === 'OWNER'
  const activeTab = owner || tab === 'members' || tab === 'node' || tab === 'history' || tab === 'limits' ? tab : 'members'
  const refreshCollaboration = runtime.refreshCollaboration
  const loadNodeHistory = runtime.loadNodeHistory
  const runtimeLoadDrafts = runtime.loadDrafts

  const setPanelOpen = (nextOpen: boolean) => {
    if (controlledOpen === undefined) setInternalOpen(nextOpen)
    onOpenChange?.(nextOpen)
  }

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  function closePanel() {
    if (dialogRef.current?.open) dialogRef.current.close()
    setPanelOpen(false)
    setNewInviteToken('')
    setNewShareToken('')
    const focusTarget = returnFocusRef?.current || triggerRef.current
    focusTarget?.focus()
  }

  function openPanel() {
    if (!dialogRef.current?.open) dialogRef.current?.showModal()
    setPanelOpen(true)
  }

  const loadMembers = useCallback(async () => {
    if (!projectId) return
    const data = await canvasMemberList(projectId)
    setMembers(data.items || [])
    setMembersLoaded(true)
  }, [projectId])

  const loadOwnerData = useCallback(async () => {
    if (!projectId || !owner) return
    const results = await Promise.allSettled([
      canvasInviteList(projectId),
      canvasApplicationList(projectId),
      canvasShareList(projectId),
      canvasProjectSettingList(projectId)
    ])
    const [inviteData, applicationData, shareData, settingData] = results
    if (inviteData.status === 'fulfilled') setInvites(inviteData.value.items || [])
    if (applicationData.status === 'fulfilled') {
      setApplications(applicationData.value.items || [])
      setApplicationsLoaded(true)
    }
    if (shareData.status === 'fulfilled') {
      setShares(shareData.value.items || [])
      setSharesLoaded(true)
    }
    if (settingData.status === 'fulfilled') setSettings(settingData.value.items || [])
    const failed = results.find((result) => result.status === 'rejected')
    if (failed?.status === 'rejected') throw failed.reason
  }, [owner, projectId])

  const reload = useCallback(async () => {
    if (!projectId) return
    setLoading(true)
    try {
      await Promise.all([loadMembers(), loadOwnerData(), refreshCollaboration()])
    } catch (error: unknown) {
      panelMessage.error(apiErrorMessage(error, 'Failed to load collaboration info'))
    } finally {
      setLoading(false)
    }
  }, [loadMembers, loadOwnerData, panelMessage, projectId, refreshCollaboration])

  const previousOpenRef = useRef(false)
  useEffect(() => {
    const justOpened = open && !previousOpenRef.current
    previousOpenRef.current = open
    if (justOpened) void reload()
  }, [open, reload])

  const loadHistory = useCallback(async (pageNum = 1) => {
    if (!activeNodeId) {
      setHistory(null)
      setHistoryPage(1)
      return
    }
    setHistoryLoading(true)
    try {
      setHistory(await loadNodeHistory(activeNodeId, pageNum))
      setHistoryPage(pageNum)
    } catch (error: unknown) {
      panelMessageRef.current.error(apiErrorMessage(error, 'Failed to load node generation history'))
    } finally {
      setHistoryLoading(false)
    }
  }, [activeNodeId, loadNodeHistory])

  const loadDrafts = useCallback(async () => {
    setDraftLoading(true)
    try {
      setDrafts(await runtimeLoadDrafts())
    } catch (error: unknown) {
      panelMessageRef.current.error(apiErrorMessage(error, 'Failed to load personal drafts'))
    } finally {
      setDraftLoading(false)
    }
  }, [runtimeLoadDrafts])

  useEffect(() => {
    if (!open || tab !== 'node') return
    const timer = window.setTimeout(() => void loadDrafts(), 0)
    return () => window.clearTimeout(timer)
  }, [loadDrafts, open, tab])

  useEffect(() => {
    if (!open || activeTab !== 'history') return
    const timer = window.setTimeout(() => void loadHistory(1), 0)
    return () => window.clearTimeout(timer)
  }, [activeTab, loadHistory, open])

  const onlineIds = useMemo(
    () => new Set((runtime.collaboration?.onlineUsers || []).map((item) => String(item.userId))),
    [runtime.collaboration?.onlineUsers]
  )

  async function runMutation(key: string, action: () => Promise<void>) {
    if (mutationRef.current) return
    mutationRef.current = key
    setPendingMutation(key)
    try {
      await action()
    } finally {
      mutationRef.current = ''
      setPendingMutation('')
    }
  }

  async function changeRole(member: CanvasMember, roleCode: 'EDITOR' | 'VIEWER') {
    await runMutation(`role:${member.userId}`, async () => {
    try {
      await canvasMemberRole({ projectId, userId: String(member.userId), roleCode })
      await loadMembers()
      panelMessage.success('Member role updated')
    } catch (error: unknown) {
      panelMessage.error(apiErrorMessage(error, 'Failed to change member role'))
    }
    })
  }

  function removeMember(member: CanvasMember) {
    Modal.confirm({
      getContainer: () => dialogRef.current || document.body,
      title: 'Remove member',
      content: `Remove ${member.nickName || member.userName || 'this member'} from the canvas?`,
      okText: 'Remove',
      cancelText: 'Cancel',
      okType: 'danger',
      className: 'create-flow-modal',
      async onOk() {
        try {
          await canvasMemberRemove(projectId, String(member.userId))
          await Promise.all([loadMembers(), refreshCollaboration()])
          panelMessage.success('Member removed')
        } catch (error: unknown) {
          panelMessage.error(apiErrorMessage(error, 'Failed to remove member'))
        }
      }
    })
  }

  async function createInvite() {
    if (uncertainInvite) return
    await runMutation('invite:create', async () => {
      const result = await createCanvasAccessLinkSafely(
        async () => (await canvasInviteList(projectId)).items || [],
        () => canvasInviteCreate({
        projectId,
        roleCode: inviteRole,
        validDays: inviteDays,
        maxUses: inviteUses
        })
      )
      if (result.status === 'created') {
        setNewInviteToken(result.value.inviteToken || '')
        await canvasInviteList(projectId).then((data) => setInvites(data.items || [])).catch(() => undefined)
        panelMessage.success('Invite created, copy the link now')
      } else if (result.status === 'uncertain') {
        if (result.rows) setInvites(result.rows)
        setUncertainInvite({ beforeIds: result.beforeIds, newActiveIds: result.newActiveIds })
        panelMessage.warning('Invite result uncertain; check new records, revoke any with no recoverable link, then retry')
      } else {
        panelMessage.error(apiErrorMessage(result.error, 'Failed to create invite'))
      }
    })
  }

  async function reconcileUncertainInvite() {
    if (!uncertainInvite) return
    try {
      const rows = (await canvasInviteList(projectId)).items || []
      setInvites(rows)
      const known = new Set(uncertainInvite.beforeIds)
      const newActiveIds = rows.filter((item) => item.status === 'ACTIVE' && !known.has(String(item.id)))
        .map((item) => String(item.id))
      if (newActiveIds.length) {
        setUncertainInvite({ ...uncertainInvite, newActiveIds })
        panelMessage.warning('A new invite with an unrecoverable token was found; revoke it first')
      } else {
        setUncertainInvite(null)
        panelMessage.success('Invite records checked, you can create again')
      }
    } catch (error: unknown) {
      panelMessage.error(apiErrorMessage(error, 'Failed to check invite records'))
    }
  }

  async function review(application: CanvasApplication, decision: 'APPROVE' | 'REJECT') {
    await runMutation(`application:${application.id}`, async () => {
    try {
      await canvasApplicationReview({ id: String(application.id), decision })
      const [applicationData, memberData, inviteData] = await Promise.all([
        canvasApplicationList(projectId),
        canvasMemberList(projectId),
        canvasInviteList(projectId)
      ])
      setApplications(applicationData.items || [])
      setMembers(memberData.items || [])
      setInvites(inviteData.items || [])
      panelMessage.success(decision === 'APPROVE' ? 'Request approved' : 'Request rejected')
    } catch (error: unknown) {
      panelMessage.error(apiErrorMessage(error, 'Failed to review request'))
    }
    })
  }

  async function revokeInvite(id: string) {
    await runMutation(`invite:revoke:${id}`, async () => {
    try {
      await canvasInviteRevoke(projectId, id)
      const rows = (await canvasInviteList(projectId)).items || []
      setInvites(rows)
      if (uncertainInvite && !rows.some((item) => item.status === 'ACTIVE' && !uncertainInvite.beforeIds.includes(String(item.id)))) {
        setUncertainInvite(null)
      }
      panelMessage.success('Invite revoked')
    } catch (error: unknown) {
      panelMessage.error(apiErrorMessage(error, 'Failed to revoke invite'))
    }
    })
  }

  async function createShare() {
    if (uncertainShare) return
    await runMutation('share:create', async () => {
      const result = await createCanvasAccessLinkSafely(
        async () => (await canvasShareList(projectId)).items || [],
        () => canvasShareCreate({ projectId, validDays: shareDays })
      )
      if (result.status === 'created') {
        setNewShareToken(result.value.shareToken || '')
        await canvasShareList(projectId).then((data) => setShares(data.items || [])).catch(() => undefined)
        panelMessage.success('Snapshot share created, copy the link now')
      } else if (result.status === 'uncertain') {
        if (result.rows) setShares(result.rows)
        setUncertainShare({ beforeIds: result.beforeIds, newActiveIds: result.newActiveIds })
        panelMessage.warning('Share result uncertain; check new records, revoke any with no recoverable link, then retry')
      } else {
        panelMessage.error(apiErrorMessage(result.error, 'Failed to create share'))
      }
    })
  }

  async function reconcileUncertainShare() {
    if (!uncertainShare) return
    try {
      const rows = (await canvasShareList(projectId)).items || []
      setShares(rows)
      const known = new Set(uncertainShare.beforeIds)
      const newActiveIds = rows.filter((item) => item.status === 'ACTIVE' && !known.has(String(item.id)))
        .map((item) => String(item.id))
      if (newActiveIds.length) {
        setUncertainShare({ ...uncertainShare, newActiveIds })
        panelMessage.warning('A new share with an unrecoverable token was found; revoke it first')
      } else {
        setUncertainShare(null)
        panelMessage.success('Share records checked, you can create again')
      }
    } catch (error: unknown) {
      panelMessage.error(apiErrorMessage(error, 'Failed to check share records'))
    }
  }

  async function updateShare(id: string) {
    await runMutation(`share:update:${id}`, async () => {
    try {
      await canvasShareUpdate(projectId, id)
      setShares((await canvasShareList(projectId)).items || [])
      panelMessage.success('Share snapshot refreshed')
    } catch (error: unknown) {
      panelMessage.error(apiErrorMessage(error, 'Failed to refresh share'))
    }
    })
  }

  async function revokeShare(id: string) {
    await runMutation(`share:revoke:${id}`, async () => {
    try {
      await canvasShareRevoke(projectId, id)
      const rows = (await canvasShareList(projectId)).items || []
      setShares(rows)
      if (uncertainShare && !rows.some((item) => item.status === 'ACTIVE' && !uncertainShare.beforeIds.includes(String(item.id)))) {
        setUncertainShare(null)
      }
      panelMessage.success('Share revoked')
    } catch (error: unknown) {
      panelMessage.error(apiErrorMessage(error, 'Failed to revoke share'))
    }
    })
  }

  const transferSetting = settings.find((item) => item.settingKey === 'asset.transfer.member.enabled')

  async function toggleTransfer(enabled: boolean) {
    if (!transferSetting) return
    await runMutation('setting:transfer', async () => {
    try {
      const updated = await canvasProjectSettingUpdate({
        projectId,
        settingKey: transferSetting.settingKey,
        expectedVersion: transferSetting.version,
        value: enabled
      })
      setSettings((current) => current.map((item) => item.settingKey === updated.settingKey ? updated : item))
      panelMessage.success('Project settings saved')
    } catch (error: unknown) {
      panelMessage.error(apiErrorMessage(error, 'Failed to save project settings'))
      try {
        setSettings((await canvasProjectSettingList(projectId)).items || [])
      } catch {
        // 保留当前设置；原请求失败后的恢复请求不能继续冒泡为未处理 Promise。
      }
    }
    })
  }

  async function exitProject() {
    try {
      await canvasMemberExit(projectId)
      panelMessage.success('You left the canvas')
      router.push('/works?tab=canvas')
    } catch (error: unknown) {
      panelMessage.error(apiErrorMessage(error, 'Failed to leave canvas'))
    }
  }

  async function copyProjectId() {
    try {
      await writeClipboardText(projectId)
      panelMessage.success('Canvas ID copied')
    } catch {
      panelMessage.error('Failed to copy canvas ID')
    }
  }

  async function selectHistoryResult(resultId: string) {
    if (!activeNodeId) return
    setHistoryLoading(true)
    try {
      await runtime.selectNodeResult(activeNodeId, resultId)
      await loadHistory()
      panelMessage.success('Node result switched')
    } catch (error: unknown) {
      panelMessage.error(apiErrorMessage(error, 'Failed to switch node result'))
    } finally {
      setHistoryLoading(false)
    }
  }

  async function applyHistoryText(taskId: string, inputObjectVersion: number, textContent: string) {
    if (!activeNodeId) return
    setHistoryLoading(true)
    try {
      await runtime.applyNodeTextResult(activeNodeId, taskId, inputObjectVersion, textContent)
      await loadHistory(historyPage)
      panelMessage.success('Text result applied to node')
    } catch (error: unknown) {
      panelMessage.error(apiErrorMessage(error, 'Failed to apply text result'))
    } finally {
      setHistoryLoading(false)
    }
  }

  async function saveCurrentDraft() {
    if (!activeNodeId) return
    setDraftLoading(true)
    try {
      const existing = drafts.find((draft) => String(draft.objectId) === activeNodeId)
      await runtime.saveNodeDraft(activeNodeId, existing?.draftVersion || 0)
      await loadDrafts()
      panelMessage.success('Personal draft saved')
    } catch (error: unknown) {
      await loadDrafts()
      panelMessage.error(apiErrorMessage(error, 'Failed to save draft, check the version'))
    } finally {
      setDraftLoading(false)
    }
  }

  async function removeDraft(draft: CanvasDraft) {
    setDraftLoading(true)
    try {
      await runtime.deleteNodeDraft(String(draft.objectId), draft.draftVersion)
      await loadDrafts()
      panelMessage.success('Draft deleted')
    } catch (error: unknown) {
      await loadDrafts()
      panelMessage.error(apiErrorMessage(error, 'Failed to delete draft'))
    } finally {
      setDraftLoading(false)
    }
  }

  function applyDraft(draft: CanvasDraft) {
    const prompt = draft.payload && typeof draft.payload === 'object' && !Array.isArray(draft.payload)
      ? String((draft.payload as Record<string, unknown>).prompt || '') : ''
    const apply = (acceptStale: boolean) => {
      try {
        runtime.applyNodeDraft(draft, acceptStale)
        panelMessage.success('Draft loaded into editor; check and save')
      } catch (error: unknown) {
        panelMessage.error(apiErrorMessage(error, 'Failed to load draft'))
      }
    }
    if (!draft.stale) { apply(false); return }
    const sharedPrompt = useStudioUiStore.getState().nodes.find((node) => node.id === String(draft.objectId))?.data.prompt || ''
    Modal.confirm({
      getContainer: () => dialogRef.current || document.body,
      title: 'Shared node updated',
      className: 'canvas-project-panel-confirm create-flow-modal',
      okText: 'Adopt personal draft',
      cancelText: 'Keep shared content',
      content: <div className="canvas-draft-compare"><strong>Current shared prompt</strong><pre>{sharedPrompt}</pre><strong>Personal draft prompt</strong><pre>{prompt}</pre><small>Adopting puts the draft in the local editor first; the server still checks the latest node version on save.</small></div>,
      onOk: () => apply(true)
    })
  }

  async function transfer(resourceId: string, assetName: string) {
    if (transferBusyId) return
    setTransferBusyId(resourceId)
    try {
      await runtime.transferResource(resourceId, assetName)
      setTransferredIds((items) => items.includes(resourceId) ? items : [...items, resourceId])
      panelMessage.success('Asset saved to personal library')
    } catch (error: unknown) {
      panelMessage.error(apiErrorMessage(error, 'Failed to save asset'))
    } finally {
      setTransferBusyId('')
    }
  }

  async function copySelection() {
    await runMutation('node:copy', async () => {
      try {
        await runtime.copyNodes(selectedNodeIds.length ? selectedNodeIds : activeNodeId ? [activeNodeId] : [])
        panelMessage.success('Node copied')
      } catch (error: unknown) {
        panelMessage.error(apiErrorMessage(error, 'Failed to copy node'))
      }
    })
  }

  async function undoCanvas() {
    await runMutation('node:undo', async () => {
      try {
        await runtime.undoLast()
        panelMessage.success('Last saved action undone')
      } catch (error: unknown) {
        panelMessage.error(apiErrorMessage(error, 'Undo failed; another member may have updated the object'))
      }
    })
  }

  const tabs: Array<{ key: PanelTab; label: string; icon: React.ReactNode; ownerOnly?: boolean }> = [
    { key: 'members', label: 'Members', icon: <TeamOutlined /> },
    { key: 'node', label: 'Node tools', icon: <AppstoreOutlined /> },
    { key: 'history', label: 'Node history', icon: <HistoryOutlined /> },
    { key: 'limits', label: 'Entitlements', icon: <ThunderboltOutlined /> },
    { key: 'access', label: 'Invites and approvals', icon: <UserAddOutlined />, ownerOnly: true },
    { key: 'shares', label: 'Shares', icon: <LinkOutlined />, ownerOnly: true },
    { key: 'settings', label: 'Permissions', icon: <SettingOutlined />, ownerOnly: true }
  ]
  const visibleTabs = tabs.filter((item) => owner || !item.ownerOnly)
  const pendingApplications = applications.filter((item) => item.status === 'PENDING').length
  const activeShares = shares.filter((item) => item.status === 'ACTIVE').length
  const historyRows = (history?.items || []).reduce<Array<{
    task: CanvasTaskHistory['items'][number]
    result: CanvasTaskHistory['items'][number]['results'][number] | null
  }>>((rows, task) => {
    if (task.results.length) rows.push(...task.results.map((result) => ({ task, result })))
    else rows.push({ task, result: null })
    return rows
  }, [])
  const selectedResources = activeNodeId ? runtime.nodeResources(activeNodeId) : []

  return (
    <>
      {showTrigger ? <Button
        ref={triggerRef}
        icon={<TeamOutlined />}
        className="canvas-project-panel-trigger"
        onClick={openPanel}
      >
        Collaborate
        {runtime.collaboration?.onlineUsers?.length ? <em>{runtime.collaboration.onlineUsers.length}</em> : null}
      </Button> : null}
      <dialog
        ref={dialogRef}
        className="canvas-project-panel"
        aria-labelledby="canvas-project-panel-title"
        onCancel={(event) => { event.preventDefault(); closePanel() }}
      >
        <ConfigProvider getPopupContainer={() => dialogRef.current || document.body}>
          {messageContextHolder}
          <div className="canvas-project-panel__layout">
            <aside className="canvas-project-panel__sidebar">
              <nav className="canvas-project-panel__tabs" role="tablist" aria-label="Canvas project management">
                {visibleTabs.map((item, index) => (
                  <button
                    key={item.key}
                    id={`canvas-project-panel-tab-${item.key}`}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === item.key}
                    aria-controls="canvas-project-panel-view"
                    tabIndex={activeTab === item.key ? 0 : -1}
                    className={activeTab === item.key ? 'is-active' : ''}
                    onClick={() => setTab(item.key)}
                    onKeyDown={(event) => {
                      const next = event.key === 'ArrowDown' ? (index + 1) % visibleTabs.length
                        : event.key === 'ArrowUp' ? (index - 1 + visibleTabs.length) % visibleTabs.length
                          : event.key === 'Home' ? 0 : event.key === 'End' ? visibleTabs.length - 1 : -1
                      if (next < 0) return
                      event.preventDefault()
                      setTab(visibleTabs[next].key)
                      document.getElementById(`canvas-project-panel-tab-${visibleTabs[next].key}`)?.focus()
                    }}
                  >
                    {item.icon}<span>{item.label}</span>
                  </button>
                ))}
              </nav>
            </aside>
            <div className="canvas-project-panel__content">
              <header className="canvas-project-panel__header">
                <span className="canvas-project-panel__brand" aria-hidden="true">{(project?.projectName || 'C').slice(0, 1)}</span>
                <div className="canvas-project-panel__title">
                  <h2 id="canvas-project-panel-title">{project?.projectName || 'Canvas project'} <Tag>{owner ? 'Owner' : runtime.role === 'EDITOR' ? 'Can edit' : 'View only'}</Tag></h2>
                  <small>Canvas ID: {projectId} <button type="button" className="canvas-project-panel__copy-id" aria-label="Copy canvas ID" onClick={() => void copyProjectId()}><CopyOutlined /></button> · {collaborationStatusText(runtime)}{runtime.collaborationError ? ` · ${runtime.collaborationError}` : ''}</small>
                </div>
                {runtime.collaborationStatus === 'paused' ? (
                  <Button size="small" type="text" icon={<LinkOutlined />} onClick={runtime.retryCollaboration}>Reconnect</Button>
                ) : null}
                <Button type="text" icon={<ReloadOutlined />} loading={loading} onClick={() => void reload()} aria-label="Refresh collaboration info" />
                <button type="button" className="canvas-project-panel__close" aria-label="Close collaboration panel" onClick={closePanel}><CloseOutlined /></button>
              </header>
              <div id="canvas-project-panel-view" className="canvas-project-panel__scroll" role="tabpanel" aria-labelledby={`canvas-project-panel-tab-${activeTab}`}>
                <div className="canvas-project-panel__overview" aria-label="Collaboration overview">
                  <div><span>Project members</span><strong>{membersLoaded ? members.length : '—'}</strong><small>{runtime.entitlements?.effectiveLimits?.maxMembersPerProject == null ? 'Active members' : `Member limit ${runtime.entitlements.effectiveLimits.maxMembersPerProject}`}</small></div>
                  <div><span>Online collaboration</span><strong>{runtime.collaboration?.onlineUsers?.length ?? '—'}</strong><small>{runtime.connected ? 'Connected' : 'Not connected'}</small></div>
                  <div><span>Pending requests</span><strong>{owner && applicationsLoaded ? pendingApplications : '—'}</strong><small>{owner ? 'Requests to handle' : 'Owner only'}</small></div>
                  <div><span>Active shares</span><strong>{owner && sharesLoaded ? activeShares : '—'}</strong><small>{owner ? 'Accessible snapshots' : 'Owner only'}</small></div>
                </div>
                <Spin spinning={loading}>
          {activeTab === 'members' ? (
            <section className="canvas-project-panel__section">
              <div className="canvas-project-panel__section-head"><h3>All members</h3><span>{membersLoaded ? `${members.length} members` : 'Not loaded'}</span></div>
              <div className="canvas-project-panel__member-table" role="table" aria-label="Canvas members">
                <div className="canvas-project-panel__member-table-head" role="row">
                  <span role="columnheader">Member</span><span role="columnheader">User ID</span><span role="columnheader">Account</span><span role="columnheader">Joined</span><span role="columnheader">Characters</span><span role="columnheader">Status</span><span role="columnheader">Actions</span>
                </div>
                {members.map((member) => (
                  <div className="canvas-member-row" role="row" key={String(member.id)}>
                    <span className="canvas-member-row__member" role="cell">
                      <span className={`canvas-member-row__avatar${onlineIds.has(String(member.userId)) ? ' is-online' : ''}`}>
                        {member.avatarUrl ? <img src={member.avatarUrl} alt="" /> : (member.nickName || member.userName || '?').slice(0, 1)}
                      </span>
                      <strong>{member.nickName || member.userName || 'Unnamed member'}</strong>
                    </span>
                    <span role="cell" title={String(member.userId)}>{String(member.userId)}</span>
                    <span role="cell" title={member.userName || ''}>{member.userName || '—'}</span>
                    <span role="cell">{dateText(member.joinedTime)}</span>
                    <span role="cell">{member.roleCode === 'OWNER' ? <Tag color="blue">Owner</Tag> : owner ? (
                        <Select value={member.roleCode} disabled={Boolean(pendingMutation)} aria-label={`Change role of ${member.nickName || member.userName || 'member'}`} options={[{ label: 'Can edit', value: 'EDITOR' }, { label: 'View only', value: 'VIEWER' }]} onChange={(value) => void changeRole(member, value)} />
                      ) : <Tag>{member.roleCode === 'EDITOR' ? 'Can edit' : 'View only'}</Tag>}</span>
                    <span role="cell">{onlineIds.has(String(member.userId)) ? 'Online' : 'Offline'}</span>
                    <span role="cell">{owner && member.roleCode !== 'OWNER' ? <Button type="text" danger icon={<DeleteOutlined />} onClick={() => removeMember(member)} aria-label={`Remove ${member.nickName || member.userName || 'member'}`} /> : '—'}</span>
                  </div>
                ))}
                {membersLoaded && !members.length ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No members" /> : null}
                {!membersLoaded && !loading ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Member info not loaded, please refresh" /> : null}
              </div>
              {!owner ? <Button danger className="canvas-project-panel__exit" onClick={() => void exitProject()}>Leave canvas</Button> : null}
            </section>
          ) : null}

          {activeTab === 'node' ? (
            <section className="canvas-project-panel__section">
              <div className="canvas-project-panel__section-head"><h3>Node actions</h3><span>{activeNode?.data.title || 'No node selected'}</span></div>
              <div className="canvas-node-actions">
                <Button disabled={!runtime.canMutate || !activeNodeId || Boolean(pendingMutation)} loading={pendingMutation === 'node:copy'} onClick={() => void copySelection()}>Duplicate selected node</Button>
                <Button disabled={!runtime.canMutate || !runtime.undoAvailable || Boolean(pendingMutation)} loading={pendingMutation === 'node:undo'} onClick={() => void undoCanvas()}>Undo last saved action</Button>
              </div>
              <div className="canvas-project-panel__section-head"><h3>Personal drafts</h3><Button size="small" type="text" icon={<ReloadOutlined />} loading={draftLoading} onClick={() => void loadDrafts()}>Refresh</Button></div>
              {runtime.role !== 'VIEWER' && activeNodeId ? <Button className="canvas-draft-save" loading={draftLoading} onClick={() => void saveCurrentDraft()}>Save node as personal draft</Button> : null}
              <div className="canvas-project-panel__list">
                {drafts.map((draft) => {
                  const payload = draft.payload && typeof draft.payload === 'object' && !Array.isArray(draft.payload) ? draft.payload as Record<string, unknown> : {}
                  const title = useStudioUiStore.getState().nodes.find((node) => node.id === String(draft.objectId))?.data.title || String(draft.objectId)
                  return <div className="canvas-draft-row" key={String(draft.objectId)}>
                    <div className="canvas-draft-row__heading"><strong>{title}</strong>{draft.stale ? <Tag color="orange">Shared content changed</Tag> : <Tag>Personal drafts</Tag>}</div>
                    <pre>{String(payload.prompt || payload.documentContent || 'Empty draft')}</pre>
                    <div className="canvas-draft-row__actions">
                      <Button size="small" disabled={runtime.role === 'VIEWER' || draftLoading} onClick={() => applyDraft(draft)}>{draft.stale ? 'Compare and load' : 'Load into editor'}</Button>
                      <Button size="small" danger disabled={draftLoading} onClick={() => void removeDraft(draft)}>Delete</Button>
                    </div>
                  </div>
                })}
                {!drafts.length ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No personal drafts" /> : null}
              </div>
              {activeNodeId ? <>
                <div className="canvas-project-panel__section-head"><h3>Node assets</h3><span>{selectedResources.length}  items</span></div>
                <div className="canvas-project-panel__list">
                  {selectedResources.map((resource) => <div className="canvas-setting-row" key={String(resource.resourceId)}>
                    <span className="canvas-project-panel__row-copy"><strong>{resource.fileName || `${resource.mediaType} asset`}</strong><small>Asset ID {resource.resourceId}</small></span>
                    {transferredIds.includes(String(resource.resourceId)) ? <Tag color="green">Saved</Tag> : <Button size="small" disabled={runtime.role === 'VIEWER' || resource.mediaType === 'AUDIO' || resource.mediaType === 'DOCUMENT' || Boolean(transferBusyId)} loading={transferBusyId === String(resource.resourceId)} onClick={() => void transfer(String(resource.resourceId), resource.fileName || activeNode?.data.title || 'Canvas asset')}>Save to library</Button>}
                  </div>)}
                  {!selectedResources.length ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No registered assets for this node" /> : null}
                </div>
              </> : null}
            </section>
          ) : null}

          {activeTab === 'history' ? (
            <section className="canvas-project-panel__section">
              <div className="canvas-project-panel__section-head">
                <h3>{activeNode ? `${activeNode.data.title} · Generation history` : 'Node generation history'}</h3>
                {activeNodeId ? <Button size="small" type="text" icon={<ReloadOutlined />} loading={historyLoading} onClick={() => void loadHistory(historyPage)}>Refresh</Button> : null}
              </div>
              {!activeNodeId ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Select a node on the canvas first" /> : (
                <Spin spinning={historyLoading}>
                  <div className="canvas-history-list">
                    {historyRows.map(({ task, result }, index) => {
                      const mediaType = String(result?.mediaType || task.mediaType || '').toUpperCase()
                      const textContent = result?.textContent == null ? '' : String(result.textContent)
                      const failed = String(task.status).toUpperCase() === 'FAILED'
                      const currentText = mediaType === 'TEXT'
                        && String(activeNode?.data.canvasCurrentTaskId || '') === String(result?.taskId || task.taskId || '')
                        && activeNode?.data.documentContent === textContent
                      return (
                        <article
                          className={`canvas-history-result${mediaType === 'TEXT' ? ' is-text' : ''}${failed ? ' is-error' : ''}`}
                          key={`${String(task.operationId || task.taskId || 'task')}-${String(result?.resultId || index)}`}
                        >
                          <div className="canvas-history-result__preview">
                            {mediaType === 'TEXT' && textContent ? <pre>{textContent}</pre>
                              : result?.resultUrl ? (mediaType === 'VIDEO'
                                  ? <video src={result.resultUrl} muted playsInline preload="metadata" />
                                  : mediaType === 'AUDIO' ? <audio src={result.resultUrl} controls preload="none" />
                                  : mediaType === 'FILE' || mediaType === 'DOCUMENT' ? <a href={result.resultUrl} download rel="noreferrer">Download attachment</a>
                                  : <img src={result.resultUrl} alt="Result" />)
                                : <span>{failed ? (task.userMessage || task.errorMessage || 'Generation failed') : 'Processing result'}</span>}
                          </div>
                          <div className="canvas-history-result__meta">
                            <strong>{mediaType === 'TEXT' ? 'Text result' : mediaType === 'VIDEO' ? 'Video result' : mediaType === 'AUDIO' ? 'Audio result' : mediaType === 'FILE' || mediaType === 'DOCUMENT' ? 'Attachment' : 'Image result'}</strong>
                            <small>{dateText(task.updateTime || task.createTime)}</small>
                            {failed && (task.userMessage || task.errorMessage) ? <small className="is-error">{task.userMessage || task.errorMessage}</small> : null}
                          </div>
                          {mediaType === 'TEXT' && textContent ? (currentText
                            ? <Tag color="blue">Applied</Tag>
                            : <Button
                                size="small"
                                disabled={!runtime.canMutate || task.inputObjectVersion == null}
                                onClick={() => void applyHistoryText(String(result?.taskId || task.taskId), Number(task.inputObjectVersion), textContent)}
                              >Apply to node</Button>)
                            : result?.selected ? <Tag color="blue">Current result</Tag> : result?.resultId && (activeNode?.data.kind !== 'voice' || mediaType === 'AUDIO') ? (
                              <Button size="small" disabled={!runtime.canMutate} onClick={() => void selectHistoryResult(String(result.resultId))}>Set as current</Button>
                            ) : failed ? <Tag color="red">Failed</Tag> : null}
                        </article>
                      )
                    })}
                    {(history?.runtimeRuns || []).map((run) => <article className={`canvas-history-result is-text${run.status === 'FAILED' ? ' is-error' : ''}`} key={`run-${run.runId}`}>
                      <div className="canvas-history-result__preview">
                        {run.resultPreview?.textContent ? <pre>{run.resultPreview.textContent}</pre> : <span>{run.status === 'FAILED' ? 'Run failed; see the node capability panel' : `Agent / Skill run ${run.status}`}</span>}
                      </div>
                      <div className="canvas-history-result__meta"><strong>{run.memberType} Run</strong><small>{dateText(run.updateTime || run.createTime)}</small><small>Run ID {run.runId}</small></div>
                      {run.status === 'SUCCEEDED' && String(run.mediaType).toUpperCase() === 'TEXT' ? <Button size="small" disabled={!runtime.canEdit} onClick={() => void runtime.adoptRun(activeNodeId, String(run.runId), 'APPEND').then(() => panelMessage.success('Appended to text')).catch((error) => panelMessage.error(apiErrorMessage(error, 'Failed to apply')))}>Append to text</Button> : <Tag>{run.status}</Tag>}
                    </article>)}
                    {!historyRows.length && !history?.runtimeRuns?.length ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No generation records" /> : null}
                  </div>
                  {(history?.total || 0) > 20 ? (
                    <Pagination
                      className="canvas-history-pagination"
                      current={historyPage}
                      pageSize={20}
                      total={history?.total || 0}
                      showSizeChanger={false}
                      disabled={historyLoading}
                      onChange={(page) => void loadHistory(page)}
                    />
                  ) : null}
                </Spin>
              )}
            </section>
          ) : null}

          {activeTab === 'limits' ? (
            <section className="canvas-project-panel__section">
              <h3>Your capabilities</h3>
              <div className="canvas-project-panel__list">
                {(runtime.entitlements?.items || []).map((item) => <div className="canvas-setting-row" key={item.entitlementCode}><span className="canvas-project-panel__row-copy"><strong>{item.name || item.entitlementCode}</strong></span><Tag color={item.enabled ? 'green' : 'default'}>{item.enabled ? 'Available' : 'Unavailable'}</Tag></div>)}
              </div>
              <h3>Project capacity</h3>
              <div className="canvas-project-panel__list">
                {Object.entries(runtime.entitlements?.effectiveLimits || {}).map(([name, limit]) => <div className="canvas-setting-row" key={name}><span className="canvas-project-panel__row-copy"><strong>{CAPACITY_LABELS[name] || name}</strong><small>Capacity limits in effect for this canvas</small></span><Tag>{limit}</Tag></div>)}
              </div>
              {!runtime.entitlements ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Entitlements unavailable; refresh the canvas later" /> : null}
            </section>
          ) : null}

          {owner && activeTab === 'access' ? (
            <section className="canvas-project-panel__section">
              <h3>Create invite</h3>
              <div className="canvas-project-panel__form-row">
                <Select value={inviteRole} onChange={setInviteRole} options={[{ label: 'Can edit', value: 'EDITOR' }, { label: 'View only', value: 'VIEWER' }]} />
                <NumberWithUnit min={1} max={365} value={inviteDays} unit=" days" onChange={setInviteDays} />
                <NumberWithUnit min={1} max={1000} value={inviteUses} unit="run" onChange={setInviteUses} />
                <Button type="primary" loading={pendingMutation === 'invite:create'} disabled={Boolean(pendingMutation) || Boolean(uncertainInvite)} onClick={() => void createInvite()}>Generate invite</Button>
              </div>
              {uncertainInvite ? <div className="canvas-project-panel__uncertain" role="alert">The last invite may have been created but its token cannot be retrieved. Recheck; revoke any "needs check" record before creating again.<Button size="small" onClick={() => void reconcileUncertainInvite()}>Recheck</Button></div> : null}
              {newInviteToken ? <Button block icon={<CopyOutlined />} onClick={() => void copySecretLink('invite', newInviteToken, panelMessage)}>Copy this invite link (not retrievable after closing)</Button> : null}
              <h3>Pending requests</h3>
              <div className="canvas-project-panel__list">
                {applications.filter((item) => item.status === 'PENDING').map((application) => (
                  <div className="canvas-access-row" key={String(application.id)}>
                    <span className="canvas-project-panel__row-copy"><strong>{application.nickName || application.userName || 'Applicant'}</strong><small>{application.applyMessage || 'No message provided'}</small></span>
                    <Tag>{application.requestedRole === 'EDITOR' ? 'Can edit' : 'View only'}</Tag>
                    <Button size="small" type="primary" icon={<CheckOutlined />} loading={pendingMutation === `application:${application.id}`} disabled={Boolean(pendingMutation)} onClick={() => void review(application, 'APPROVE')}>Approve</Button>
                    <Button size="small" icon={<CloseOutlined />} disabled={Boolean(pendingMutation)} onClick={() => void review(application, 'REJECT')}>Reject</Button>
                  </div>
                ))}
                {!applications.some((item) => item.status === 'PENDING') ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No pending requests" /> : null}
              </div>
              <h3>Invite history</h3>
              <div className="canvas-project-panel__list">
                {invites.map((invite) => (
                  <div className="canvas-access-row" key={String(invite.id)}>
                    <span className="canvas-project-panel__row-copy"><strong>{invite.roleCode === 'EDITOR' ? 'Editor invite' : 'Viewer invite'}</strong><small>{dateText(invite.expireTime)}  expires · remaining {invite.remainingUses} run</small></span>
                    {uncertainInvite?.newActiveIds.includes(String(invite.id)) ? <Tag color="warning">Needs check</Tag> : null}
                    <Tag color={invite.status === 'ACTIVE' ? 'green' : 'default'}>{ACCESS_STATUS_LABELS[invite.status] ?? invite.status}</Tag>
                    {invite.status === 'ACTIVE' ? <Button size="small" danger loading={pendingMutation === `invite:revoke:${invite.id}`} disabled={Boolean(pendingMutation)} onClick={() => void revokeInvite(String(invite.id))}>Revoke</Button> : null}
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {owner && activeTab === 'shares' ? (
            <section className="canvas-project-panel__section">
              <h3>Create read-only snapshot</h3>
              <div className="canvas-project-panel__form-row">
                <NumberWithUnit min={1} max={365} value={shareDays} unit=" days" onChange={setShareDays} />
                <Button type="primary" icon={<LinkOutlined />} loading={pendingMutation === 'share:create'} disabled={Boolean(pendingMutation) || Boolean(uncertainShare)} onClick={() => void createShare()}>Create share</Button>
              </div>
              {uncertainShare ? <div className="canvas-project-panel__uncertain" role="alert">The last share may have been created but its token cannot be retrieved. Recheck; revoke any "needs check" record before creating again.<Button size="small" onClick={() => void reconcileUncertainShare()}>Recheck</Button></div> : null}
              {newShareToken ? <Button block icon={<CopyOutlined />} onClick={() => void copySecretLink('share', newShareToken, panelMessage)}>Copy this share link (not retrievable after closing)</Button> : null}
              <h3>Share records</h3>
              <div className="canvas-project-panel__list">
                {shares.map((share) => (
                  <div className="canvas-access-row" key={String(share.id)}>
                    <span className="canvas-project-panel__row-copy"><strong>Version {share.snapshotRevision}</strong><small>{dateText(share.expireTime)}  expires</small></span>
                    {uncertainShare?.newActiveIds.includes(String(share.id)) ? <Tag color="warning">Needs check</Tag> : null}
                    <Tag color={share.status === 'ACTIVE' ? 'green' : 'default'}>{ACCESS_STATUS_LABELS[share.status] ?? share.status}</Tag>
                    {share.status === 'ACTIVE' ? <><Button size="small" loading={pendingMutation === `share:update:${share.id}`} disabled={Boolean(pendingMutation)} onClick={() => void updateShare(String(share.id))}>Refresh snapshot</Button><Button size="small" danger loading={pendingMutation === `share:revoke:${share.id}`} disabled={Boolean(pendingMutation)} onClick={() => void revokeShare(String(share.id))}>Revoke</Button></> : null}
                  </div>
                ))}
                {!shares.length ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No share records" /> : null}
              </div>
            </section>
          ) : null}

          {owner && activeTab === 'settings' ? (
            <section className="canvas-project-panel__section">
              <h3>Asset saving permission</h3>
              <div className="canvas-setting-row">
                <span className="canvas-project-panel__row-copy"><strong>Allow members to save assets</strong><small>When on, editors can save canvas assets to their own library.</small></span>
                <Switch checked={Boolean(transferSetting?.value)} loading={pendingMutation === 'setting:transfer'} disabled={!transferSetting || Boolean(pendingMutation)} onChange={(value) => void toggleTransfer(value)} />
              </div>
            </section>
          ) : null}
                </Spin>
              </div>
            </div>
          </div>
        </ConfigProvider>
      </dialog>
    </>
  )
}
