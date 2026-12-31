'use client'

import { withAppBasePath } from '@/utils/appBasePath'
/* eslint-disable @next/next/no-img-element -- 画布封面来自业务 CDN，需保留原图加载行为。 */

import { ArrowRightOutlined, DeleteOutlined, EditOutlined, EllipsisOutlined, ImportOutlined, LoadingOutlined, PictureOutlined } from '@ant-design/icons'
import { Button, Dropdown, Input, Modal, Pagination, Select, message } from 'antd'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { canvasPublicationStateLabel } from '@/utils/canvas/canvasPublicationState'
import type { CanvasProjectSummary } from '@/types/canvas-api'
import { canvasProjectImport, canvasProjectList, canvasProjectUpdate } from '@/utils/business/canvas'
import { uploadImageToOssWithToast } from '@/utils/ossUpload'
import { apiErrorMessage } from '@/utils/apiError'
import { canvasOperationId } from '@/utils/canvas/canvasId'
import { canvasRetryLedger } from '@/utils/canvas/canvasRetryLedger'
import { stableCanvasJson } from '@/utils/canvas/canvasWorkspaceAdapter'
import { buildLegacyCanvasImport, listLegacyCanvasCandidates, type LegacyCanvasCandidate } from '@/utils/canvas/canvasLegacyImport'
import { HomeCanvasNodeThumb } from '~/components/home/theme/HomeCanvasNodeThumb'
import WorksLibraryAddCard from '@/components/home/WorksLibraryAddCard'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'
import { emptyImageIconUrl } from '@/utils/emptyImageIcon'
import { useCreateDefaultCanvasProject } from '@/hooks/useCreateDefaultCanvasProject'
import { openCanvasProjectPage, reserveCanvasProjectPage } from '@/utils/canvas/canvasProjectNavigation'
import { deleteCanvasProjectAfterCancellingQueuedTasks } from '@/utils/canvas/canvasProjectDeletion'
import './canvas-project-collection.css'

const PAGE_SIZE = 24

function publicationCaption(project: CanvasProjectSummary, badge = false) {
  const state = project.publicationState
  const label = canvasPublicationStateLabel(state)
  const publicLink = state?.isPublic && state.publishedId ? (
    <a href={withAppBasePath(`/canvas/work?publicationId=${encodeURIComponent(state.publishedId)}`)} target="_blank" rel="noopener noreferrer"
      onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>Public work</a>
  ) : null
  if (badge) return (
    <small className="canvas-project-card__publication" title={state?.isDerivative ? `${label} · copy` : undefined}>
      {publicLink ?? label}
    </small>
  )
  return <small>{label}{state?.isDerivative ? ' · copy' : ''}{publicLink ? <> · {publicLink}</> : null}</small>
}

function projectIdOf(project: CanvasProjectSummary): string {
  return String(project.projectId)
}

function HomeRecentPlusIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M9 3.25v11.5M3.25 9h11.5" />
    </svg>
  )
}

function CanvasProjectActions({
  project,
  variant,
  busy,
  onCover,
  onRename,
  onDelete
}: {
  project: CanvasProjectSummary
  variant: 'home' | 'library'
  busy: boolean
  onCover: () => void
  onRename: () => void
  onDelete: () => void
}) {
  if (project.roleCode !== 'OWNER') return null
  const name = project.projectName || 'Untitled canvas'
  return (
    <div className="canvas-project-card__actions-wrap" onClick={(event) => event.stopPropagation()}>
      <Dropdown
        trigger={['click']}
        placement="bottomRight"
        rootClassName={`canvas-project-actions-menu canvas-project-actions-menu--${variant}`}
        menu={{
          items: [
            { key: 'cover', icon: <PictureOutlined />, label: 'Change cover' },
            { key: 'rename', icon: <EditOutlined />, label: 'Rename' },
            { key: 'delete', icon: <DeleteOutlined />, label: 'Delete', danger: true }
          ],
          onClick: ({ key, domEvent }) => {
            domEvent.stopPropagation()
            if (key === 'cover') onCover()
            else if (key === 'rename') onRename()
            else if (key === 'delete') onDelete()
          }
        }}
      >
        <button
          type="button"
          className="canvas-project-card__actions"
          aria-label={`More actions for ${name}`}
          disabled={busy}
          onClick={(event) => event.stopPropagation()}
        >
          {busy ? <LoadingOutlined spin /> : <EllipsisOutlined />}
        </button>
      </Dropdown>
    </div>
  )
}

type CanvasProjectCollectionProps = {
  variant: 'home' | 'library'
  enabled?: boolean
  /** 作品库页把搜索放进顶栏。传入后列表不再自带搜索框。 */
  query?: string
  onQueryChange?: (value: string) => void
  /** 把「导入本地画布」交给作品库顶栏，避免列表再长出第二行工具条。 */
  onToolbarExtra?: (node: ReactNode | null) => void
}

function formatCanvasUpdatedAt(value?: string | null) {
  if (!value) return '--'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value.slice(0, 10)
  return date.toLocaleDateString('en-US', { year: 'numeric', month: '2-digit', day: '2-digit' })
}

export function CanvasProjectCollection(props: CanvasProjectCollectionProps) {
  return <CanvasProjectCollectionContent {...props} />
}

function CanvasProjectCollectionContent({
  variant,
  enabled = true,
  query: queryProp,
  onQueryChange,
  onToolbarExtra
}: CanvasProjectCollectionProps) {
  const router = useRouter()
  const { createAndEnter, creating } = useCreateDefaultCanvasProject()
  const [items, setItems] = useState<CanvasProjectSummary[]>([])
  const [loading, setLoading] = useState(enabled)
  const [internalQuery, setInternalQuery] = useState('')
  const query = queryProp ?? internalQuery
  const setQuery = onQueryChange ?? setInternalQuery
  const searchOwnedByParent = queryProp !== undefined
  const [pageNum, setPageNum] = useState(1)
  const [pageQuery, setPageQuery] = useState(query)
  if (pageQuery !== query) {
    setPageQuery(query)
    setPageNum(1)
  }
  const [total, setTotal] = useState(0)
  const [legacyCandidates, setLegacyCandidates] = useState<LegacyCanvasCandidate[]>([])
  const [importCandidate, setImportCandidate] = useState<LegacyCanvasCandidate | null>(null)
  const [importing, setImporting] = useState(false)
  const [renameProject, setRenameProject] = useState<CanvasProjectSummary | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [busyProjectId, setBusyProjectId] = useState<string | null>(null)
  const [loadedCovers, setLoadedCovers] = useState<Record<string, boolean>>({})
  const coverInputRef = useRef<HTMLInputElement | null>(null)
  const coverTargetRef = useRef<CanvasProjectSummary | null>(null)
  const requestSequenceRef = useRef(0)

  const load = useCallback(async (search = '', pageNumber = 1) => {
    if (!enabled) {
      setItems([])
      setLoading(false)
      return
    }
    const sequence = ++requestSequenceRef.current
    setLoading(true)
    try {
      const page = await canvasProjectList({
        projectName: search.trim() || undefined,
        sortBy: 'UPDATED_AT',
        sortDirection: 'DESC',
        pageNum: variant === 'home' ? 1 : pageNumber,
        pageSize: variant === 'home' ? 4 : PAGE_SIZE
      })
      if (sequence === requestSequenceRef.current) {
        setItems(Array.isArray(page?.items) ? page.items : [])
        setTotal(Number(page?.total) || 0)
      }
    } catch (error: unknown) {
      if (sequence !== requestSequenceRef.current) return
      const detail = error as { msg?: string; message?: string }
      message.error(detail?.msg || detail?.message || 'Failed to query free canvases')
      setItems([])
      setTotal(0)
    } finally {
      if (sequence === requestSequenceRef.current) setLoading(false)
    }
  }, [enabled, variant])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(query, pageNum), variant === 'library' ? 350 : 0)
    return () => window.clearTimeout(timer)
  }, [load, pageNum, query, variant])

  useEffect(() => {
    if (variant !== 'library' || !enabled) return
    const timer = window.setTimeout(() => {
      try { setLegacyCandidates(listLegacyCanvasCandidates(window.localStorage)) }
      catch { setLegacyCandidates([]) }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [enabled, variant])

  useEffect(() => {
    if (!onToolbarExtra) return
    if (variant !== 'library' || legacyCandidates.length === 0) {
      onToolbarExtra(null)
      return
    }
    onToolbarExtra(
      <Button icon={<ImportOutlined />} onClick={() => setImportCandidate(legacyCandidates[0])}>Import local canvas</Button>
    )
    return () => onToolbarExtra(null)
  }, [legacyCandidates, onToolbarExtra, variant])

  async function importLegacy() {
    if (!importCandidate || importing) return
    const page = reserveCanvasProjectPage()
    setImporting(true)
    try {
      const candidateRequest = buildLegacyCanvasImport(importCandidate, canvasOperationId('import'))
      const fingerprint = stableCanvasJson(Object.fromEntries(
        Object.entries(candidateRequest).filter(([key]) => key !== 'operationId')
      ))
      const retryScope = `project:import:${importCandidate.scopeKey}`
      const request = { ...candidateRequest, operationId: canvasRetryLedger.getOrCreate(retryScope, fingerprint, () => candidateRequest.operationId) }
      const result = await canvasProjectImport(request)
      canvasRetryLedger.clear(retryScope, fingerprint)
      if (Object.keys(result.idMap || {}).length !== request.objects.length) {
        message.warning('Project created, but object mapping is incomplete; open it and check the content')
      } else {
        message.success('Local canvas imported')
      }
      setImportCandidate(null)
      page.assign(String(result.projectId))
    } catch (error: unknown) {
      page.cancel()
      const detail = error as { msg?: string; message?: string }
      message.error(detail?.msg || detail?.message || 'Import failed; you can retry this request')
    } finally {
      setImporting(false)
    }
  }

  const visibleItems = useMemo(
    () => variant === 'home' ? items.slice(0, 4) : items,
    [items, variant]
  )

  function remove(project: CanvasProjectSummary) {
    Modal.confirm({
      title: 'Delete free canvas',
      content: `Delete "${project.projectName || 'Untitled canvas'}"? Cancelable queued tasks stop first; this cannot be undone.`,
      okText: 'Delete',
      cancelText: 'Cancel',
      okType: 'danger',
      className: 'create-flow-modal',
      async onOk() {
        try {
          const result = await deleteCanvasProjectAfterCancellingQueuedTasks(projectIdOf(project), String(project.workspaceId))
          message.success(result.cancelledTaskCount > 0
            ? `Stopped ${result.cancelledTaskCount} queued tasks and deleted the canvas`
            : 'Free canvas deleted')
          await load(query, pageNum)
        } catch (error: unknown) {
          const detail = error as { msg?: string; message?: string }
          message.error(detail?.msg || detail?.message || 'Failed to delete free canvas')
        }
      }
    })
  }

  function beginRename(project: CanvasProjectSummary) {
    setRenameValue(project.projectName || '')
    setRenameProject(project)
  }

  async function saveRename() {
    if (!renameProject || busyProjectId) return
    const name = renameValue.trim()
    if (!name) {
      message.warning('Enter a canvas name')
      return
    }
    if (name === renameProject.projectName) {
      setRenameProject(null)
      return
    }
    setBusyProjectId(projectIdOf(renameProject))
    try {
      await canvasProjectUpdate({ projectId: projectIdOf(renameProject), projectName: name })
      message.success('Canvas renamed')
      setRenameProject(null)
      await load(query, pageNum)
    } catch (error: unknown) {
      message.error(apiErrorMessage(error, 'Failed to rename'))
    } finally {
      setBusyProjectId(null)
    }
  }

  async function updateCover(file: File | undefined) {
    const project = coverTargetRef.current
    coverTargetRef.current = null
    if (!project || !file) return
    if (!file.type.startsWith('image/')) {
      message.error('Choose an image file')
      return
    }
    setBusyProjectId(projectIdOf(project))
    try {
      const coverUrl = await uploadImageToOssWithToast(file)
      if (!coverUrl) return
      if (coverUrl.length > 500) throw new Error('Cover URL too long, use another image')
      await canvasProjectUpdate({ projectId: projectIdOf(project), coverUrl })
      message.success('Cover updated')
      await load(query, pageNum)
    } catch (error: unknown) {
      message.error(apiErrorMessage(error, 'Failed to update cover'))
    } finally {
      setBusyProjectId(null)
    }
  }

  function openProjectFromKey(event: KeyboardEvent<HTMLElement>, projectId: string) {
    if (event.target !== event.currentTarget) return
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    openCanvasProjectPage(projectId)
  }

  function projectActions(project: CanvasProjectSummary) {
    return (
      <CanvasProjectActions
        project={project}
        variant={variant}
        busy={busyProjectId === projectIdOf(project)}
        onCover={() => {
          coverTargetRef.current = project
          coverInputRef.current?.click()
        }}
        onRename={() => beginRename(project)}
        onDelete={() => remove(project)}
      />
    )
  }

  const libraryCards = (
    <div className="works-lib-grid canvas-project-grid">
      <WorksLibraryAddCard
        label={creating ? 'Creating…' : 'New canvas'}
        disabled={creating}
        icon={creating ? <LoadingOutlined spin /> : undefined}
        onClick={() => void createAndEnter()}
      />
      {loading
        ? Array.from({ length: 4 }, (_, index) => (
          <article key={`canvas-skeleton-${index}`} className="works-lib-card canvas-project-card" aria-hidden="true">
            <div className="works-lib-card__cover works-lib-card__cover--placeholder" />
            <div className="works-lib-card__body" />
          </article>
        ))
        : visibleItems.map((project) => {
          const projectId = projectIdOf(project)
          const projectName = project.projectName || 'Untitled canvas'
          const coverUrl = project.coverUrl?.trim() || ''
          return (
            <article
              key={projectId}
              className="works-lib-card canvas-project-card"
              role="link"
              aria-label={projectName}
              tabIndex={0}
              onClick={() => openCanvasProjectPage(projectId)}
              onKeyDown={(event) => openProjectFromKey(event, projectId)}
            >
              <div className={`works-lib-card__cover${coverUrl ? '' : ' works-lib-card__cover--placeholder'}`}>
                {coverUrl ? (
                  <img
                    className={`works-lib-card__cover-img${loadedCovers[projectId] ? ' is-loaded' : ''}`}
                    src={coverUrl}
                    alt=""
                    onLoad={() => setLoadedCovers((current) => current[projectId] ? current : { ...current, [projectId]: true })}
                  />
                ) : (
                  <img className="card-cover-placeholder-icon" src={emptyImageIconUrl} alt="" width={88} height={88} draggable={false} />
                )}
                {projectActions(project)}
              </div>
              <div className="works-lib-card__body">
                <div className="canvas-project-card__heading">
                  <h3 className="works-lib-card__title">
                    <StudioCanvasTooltip title={projectName}><span>{projectName}</span></StudioCanvasTooltip>
                  </h3>
                  {publicationCaption(project, true)}
                </div>
                <div className="works-lib-card__row">
                  <span className="works-lib-card__updated">Last updated {formatCanvasUpdatedAt(project.updateTime)}</span>
                </div>
              </div>
            </article>
          )
        })}
    </div>
  )

  const recentCards = (
    <div className="home-recent">
      <button
        type="button"
        className="home-recent-card home-recent-card--new home-spot"
        disabled={creating}
        aria-busy={creating}
        onClick={() => void createAndEnter()}
      >
        <span className="home-recent-card__plus">{creating ? <LoadingOutlined spin /> : <HomeRecentPlusIcon />}</span>
        <b>{creating ? 'Creating…' : 'New canvas'}</b>
      </button>
      {visibleItems.map((project) => {
        const projectId = projectIdOf(project)
        const projectName = project.projectName || 'Untitled canvas'
        return (
          <article
            key={projectId}
            className="home-recent-card home-spot"
            role="link"
            tabIndex={0}
            onClick={() => openCanvasProjectPage(projectId)}
            onKeyDown={(event) => openProjectFromKey(event, projectId)}
          >
            <div className="home-recent-card__thumb">
              <HomeCanvasNodeThumb seedKey={projectId} image={project.coverUrl} />
            </div>
            {projectActions(project)}
            <div className="home-recent-card__meta">
              <StudioCanvasTooltip title={projectName}><b>{projectName}</b></StudioCanvasTooltip>
              {publicationCaption(project)}
              <small>{project.updateTime ? `Edited ${project.updateTime.slice(0, 16)}` : 'Keep creating'}</small>
            </div>
          </article>
        )
      })}
    </div>
  )

  return (
    <>
      <input
        ref={coverInputRef}
        className="canvas-project-cover-input"
        type="file"
        accept="image/*"
        aria-label="Choose canvas cover image"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          void updateCover(file)
        }}
      />
      {variant === 'home' ? (
        enabled && !loading ? (
          <section className="home-recent-section" aria-label="Recent canvases">
            <div className="home-recent-section__heading">
              <h2>Recent canvases</h2>
              <button type="button" className="home-recent-section__more" onClick={() => router.push('/works?tab=canvas')}>
                View all <ArrowRightOutlined aria-hidden="true" />
              </button>
            </div>
            {recentCards}
          </section>
        ) : null
      ) : (
        <section className="canvas-library-projects">
          {!searchOwnedByParent ? (
            <div className="canvas-library-projects__toolbar">
              {!onToolbarExtra && legacyCandidates.length > 0 ? <Button icon={<ImportOutlined />} onClick={() => setImportCandidate(legacyCandidates[0])}>Import local canvas</Button> : null}
              <Input.Search
                allowClear
                value={query}
                placeholder="Search canvas name"
                onChange={(event) => { setPageNum(1); setQuery(event.target.value) }}
              />
            </div>
          ) : null}
          {libraryCards}
          {!loading && query.trim() && visibleItems.length === 0 ? (
            <p className="canvas-library-projects__note">No matching canvases</p>
          ) : null}
          {total > PAGE_SIZE ? <Pagination className="canvas-project-pagination" current={pageNum} pageSize={PAGE_SIZE} total={total} showSizeChanger={false} onChange={setPageNum} /> : null}
        </section>
      )}
      <Modal
        open={Boolean(renameProject)}
        title="Rename canvas"
        rootClassName={`canvas-project-rename-modal canvas-project-rename-modal--${variant}`}
        className="create-flow-modal"
        okText="Save"
        cancelText="Cancel"
        okButtonProps={{ loading: Boolean(busyProjectId), disabled: !renameValue.trim() }}
        mask={{ closable: false }}
        onOk={() => void saveRename()}
        onCancel={() => { if (!busyProjectId) setRenameProject(null) }}
      >
        <Input
          autoFocus
          maxLength={100}
          showCount
          value={renameValue}
          aria-label="Canvas name"
          onChange={(event) => setRenameValue(event.target.value)}
          onPressEnter={() => void saveRename()}
        />
      </Modal>
      <Modal
        open={Boolean(importCandidate)}
        title="Import local free canvas"
        className="create-flow-modal"
        okText="Import and open"
        okButtonProps={{ loading: importing, disabled: !importCandidate }}
        cancelButtonProps={{ disabled: importing }}
        closable={!importing}
        mask={{ closable: false }}
        onOk={() => void importLegacy()}
        onCancel={() => setImportCandidate(null)}
      >
        <p>Choose an old free canvas saved in this browser. Import creates a new project and keeps the local data.</p>
        <Select
          className="canvas-project-import-select"
          aria-label="Choose local canvas"
          value={importCandidate?.scopeKey || ''}
          options={legacyCandidates.map((candidate) => ({ value: candidate.scopeKey, label: `${candidate.title} · ${candidate.nodeCount} nodes` }))}
          getPopupContainer={(trigger) => trigger.parentElement || document.body}
          onChange={(scopeKey) => {
            setImportCandidate(legacyCandidates.find((candidate) => candidate.scopeKey === scopeKey) || null)
          }}
        />
        {importCandidate ? <p className="canvas-project-import-note">
          Will import {importCandidate.objectCount}  objects. Old tasks, personal assets, temporary media URLs and old workspace asset IDs are not migrated;
          {importCandidate.omittedMediaCount > 0 ? ` ${importCandidate.omittedMediaCount} nodes need media re-linked.` : 'No media needs re-linking.'}
          {importCandidate.repairedEntries > 0 ? ` ${importCandidate.repairedEntries} damaged local records were excluded from the preview.` : ''}
        </p> : null}
      </Modal>
    </>
  )
}
