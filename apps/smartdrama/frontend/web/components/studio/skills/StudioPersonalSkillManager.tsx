'use client'

/* eslint-disable @next/next/no-img-element -- Skill covers are authorized runtime uploads. */
import { useEffect, useRef, useState } from 'react'
import { Modal } from 'antd'
import { StudioIconGlyph } from '@/components/studio/theme/StudioIconGlyph'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'
import { StudioCanvasDropdownPopover } from '@/components/studio/canvas/StudioCanvasDropdownMenu'
import { canvasUserModelList } from '@/utils/business/model'
import { apiErrorMessage } from '@/utils/apiError'
import * as api from '@/utils/business/canvasPersonalSkill'
import { skillDraftPayload } from '@/utils/studio/canvasSkillAuthoring'
import type {
  CanvasPersonalSkill,
  CanvasSkillDraft,
  CanvasSkillValidation,
  CanvasSkillVersion
} from '@/types/canvas-skill-api'
import type { UserModelListItem } from '@/types/business-api'
import { StudioSkillDraftEditor } from './StudioSkillDraftEditor'
import './studio-personal-skill.css'

export function StudioPersonalSkillManager({
  open,
  onClose,
  onChanged
}: {
  open: boolean
  onClose: () => void
  onChanged: () => void
}) {
  const closeRequestRef = useRef<(() => void) | null>(null)
  return (
    <Modal
      open={open}
      onCancel={() => closeRequestRef.current?.()}
      title={null}
      footer={null}
      closable={false}
      width={1120}
      centered
      destroyOnHidden
      className="studio-personal-skill-modal"
      getContainer={() => document.querySelector<HTMLElement>('.studio-workspace') || document.body}
    >
      {open ? (
        <PersonalSkillWorkspace
          onClose={onClose}
          onChanged={onChanged}
          closeRequestRef={closeRequestRef}
        />
      ) : null}
    </Modal>
  )
}

function PersonalSkillWorkspace({
  onClose,
  onChanged,
  closeRequestRef
}: Omit<Parameters<typeof StudioPersonalSkillManager>[0], 'open'> & {
  closeRequestRef: { current: (() => void) | null }
}) {
  const [modal, modalContext] = Modal.useModal()
  const [items, setItems] = useState<CanvasPersonalSkill[]>([])
  const [page, setPage] = useState(1),
    [total, setTotal] = useState(0)
  const [query, setQuery] = useState(''),
    [keyword, setKeyword] = useState('')
  const [selected, setSelected] = useState<CanvasPersonalSkill | null>(null)
  const [draft, setDraft] = useState<CanvasSkillDraft | null>(null)
  const [baseline, setBaseline] = useState('')
  const [versions, setVersions] = useState<CanvasSkillVersion[]>([])
  const [versionPage, setVersionPage] = useState(1),
    [versionTotal, setVersionTotal] = useState(0)
  const [versionCode, setVersionCode] = useState('')
  const [publishedDraft, setPublishedDraft] = useState(false)
  const [validation, setValidation] = useState<CanvasSkillValidation | null>(null)
  const [models, setModels] = useState<UserModelListItem[]>([])
  const [allowPublic, setAllowPublic] = useState(false)
  const [policyError, setPolicyError] = useState('')
  const [busy, setBusy] = useState(false),
    [listLoading, setListLoading] = useState(false)
  const [error, setError] = useState(''),
    [notice, setNotice] = useState('')
  const [tab, setTab] = useState<'files' | 'versions' | 'identity'>('files')
  const [identity, setIdentity] = useState({
    name: '',
    description: '',
    visibility: 'PRIVATE' as 'PRIVATE' | 'PUBLIC',
    status: '0' as '0' | '1'
  })
  const [disk, setDisk] = useState('KEEP')
  const [diskOpen, setDiskOpen] = useState(false)
  const lock = useRef(false),
    alive = useRef(true)
  const leaveDialog = useRef<Promise<boolean> | null>(null)
  const leaveResolver = useRef<((value: boolean) => void) | null>(null)
  const dirty = Boolean(draft && JSON.stringify(skillDraftPayload(draft)) !== baseline)
  const identityDirty = Boolean(
    selected &&
      (identity.name !== selected.name ||
        identity.description !== (selected.description || '') ||
        identity.visibility !== selected.visibility ||
        identity.status !== selected.status ||
        disk !== 'KEEP')
  )
  const confirmLeave = () => {
    if (!dirty && !identityDirty) return Promise.resolve(true)
    if (leaveDialog.current) return leaveDialog.current
    leaveDialog.current = new Promise<boolean>((resolve) => {
      leaveResolver.current = resolve
      modal.confirm({
        title: 'Keep unsaved changes?',
        content: 'This Skill has unsaved changes. Continuing discards them.',
        okText: 'Discard',
        cancelText: 'Keep editing',
        centered: true,
        className: 'create-flow-modal',
        getContainer: () => document.querySelector<HTMLElement>('.studio-workspace') || document.body,
        onOk: () => resolve(true),
        onCancel: () => resolve(false)
      })
    }).finally(() => {
      leaveDialog.current = null
      leaveResolver.current = null
    })
    return leaveDialog.current
  }
  const close = async () => {
    if (!lock.current && (await confirmLeave()) && !lock.current && alive.current) onClose()
  }
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      leaveResolver.current?.(false)
    }
  }, [])
  useEffect(() => {
    closeRequestRef.current = () => {
      void close()
    }
    return () => {
      closeRequestRef.current = null
    }
  })

  useEffect(() => {
    let active = true
    void api
      .personalSkillPublicationSettings()
      .then((result) => {
        if (active) setAllowPublic(result.allowUserPublicSkills)
      })
      .catch((cause) => {
        if (active) setPolicyError(apiErrorMessage(cause, 'Failed to read public settings; can\'t publish publicly'))
      })
    void canvasUserModelList({ modelType: 'text' })
      .then((result) => {
        if (active) setModels(result)
      })
      .catch((cause) => {
        if (active) setNotice('Failed to read model catalog; existing config kept: ' + apiErrorMessage(cause))
      })
    return () => {
      active = false
    }
  }, [])
  useEffect(() => {
    let active = true
    setListLoading(true)
    void api
      .personalSkillList(page, keyword)
      .then((result) => {
        if (active) {
          setItems(result.items)
          setTotal(result.total)
        }
      })
      .catch((cause) => {
        if (active) setError(apiErrorMessage(cause, 'Failed to read my Skills'))
      })
      .finally(() => {
        if (active) setListLoading(false)
      })
    return () => {
      active = false
    }
  }, [page, keyword])

  const refresh = async (resetIdentity = false) => {
    const result = await api.personalSkillList(page, keyword)
    if (!alive.current) return
    setItems(result.items)
    setTotal(result.total)
    // Current identity may live on a different page; do not infer deletion from pagination.
    const fresh = result.items.find((item) => item.id === selected?.id)
    if (fresh) {
      setSelected(fresh)
      if (resetIdentity) {
        setIdentity({
          name: fresh.name,
          description: fresh.description || '',
          visibility: fresh.visibility,
          status: fresh.status
        })
        setDisk('KEEP')
      }
    }
  }
  const choose = async (item: CanvasPersonalSkill, baseVersionId?: string) => {
    if (lock.current || !(await confirmLeave()) || lock.current || !alive.current) return
    lock.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const [body, pageResult] = await Promise.all([
        api.personalSkillDraft(item.id, baseVersionId),
        api.personalSkillVersions(item.id)
      ])
      if (!alive.current) return
      const next = {
        ...body,
        resources: body.resources || [],
        relations: body.relations || []
      }
      setSelected(item)
      setIdentity({
        name: item.name,
        description: item.description || '',
        visibility: item.visibility,
        status: item.status
      })
      setDisk('KEEP')
      setDraft(next)
      setBaseline(JSON.stringify(skillDraftPayload(next)))
      setValidation(null)
      setVersions(pageResult.items)
      setVersionPage(1)
      setVersionTotal(pageResult.total)
      setVersionCode('')
      setPublishedDraft(false)
      setTab('files')
      if (baseVersionId && body.baseVersionId !== baseVersionId)
        setNotice('Loaded the existing server edit draft; it takes precedence over the chosen base version and was not overwritten.')
    } catch (cause) {
      if (alive.current) setError(apiErrorMessage(cause, 'Failed to read draft'))
    } finally {
      lock.current = false
      if (alive.current) setBusy(false)
    }
  }
  const run = async (work: () => Promise<void>) => {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await work()
    } catch (cause) {
      if (alive.current) setError(apiErrorMessage(cause, 'Action failed; edits kept'))
    } finally {
      lock.current = false
      if (alive.current) setBusy(false)
    }
  }
  const committed = async (text: string, resetIdentity = false) => {
    if (!alive.current) return
    setNotice(text)
    onChanged()
    try {
      await refresh(resetIdentity)
    } catch (cause) {
      if (alive.current) setError('Done, but list refresh failed, reload: ' + apiErrorMessage(cause))
    }
  }
  const save = () =>
    run(async () => {
      if (!draft) return
      const result = await api.personalSkillSave(skillDraftPayload(draft))
      if (!alive.current) return
      const next = {
        ...result,
        resources: result.resources || [],
        relations: result.relations || []
      }
      setDraft(next)
      setBaseline(JSON.stringify(skillDraftPayload(next)))
      setValidation(null)
      await committed('Draft saved; released version and running tasks unchanged.')
    })
  const validate = () =>
    run(async () => {
      if (draft) {
        const result = await api.personalSkillValidate(skillDraftPayload(draft, false))
        if (alive.current) setValidation(result)
      }
    })
  const publish = () =>
    run(async () => {
      if (
        !selected ||
        !draft?.draftId ||
        !draft.draftDigest ||
        dirty ||
        publishedDraft ||
        !versionCode.trim()
      )
        return
      const version = await api.personalSkillPublish(
        draft.draftId,
        draft.draftDigest,
        versionCode.trim()
      )
      if (!alive.current) return
      setPublishedDraft(true)
      setVersionCode('')
      setTab('versions')
      await committed('Version published; enable it in the version list. Publishing doesn\'t make it public.')
      try {
        const [result, body] = await Promise.all([
          api.personalSkillVersions(selected.id),
          api.personalSkillDraft(selected.id, version.id)
        ])
        if (alive.current) {
          const next = { ...body, resources: body.resources || [], relations: body.relations || [] }
          setDraft(next)
          setBaseline(JSON.stringify(skillDraftPayload(next)))
          setValidation(null)
          setPublishedDraft(false)
          setVersions(result.items)
          setVersionPage(1)
          setVersionTotal(result.total)
        }
      } catch (cause) {
        if (alive.current)
          setError(
            'Version published but draft read failed; reselect the Skill: ' + apiErrorMessage(cause)
          )
      }
    })
  const activate = (versionId: string) =>
    run(async () => {
      if (!selected) return
      await api.personalSkillActivate(selected.id, versionId, selected.currentVersionId || null)
      if (alive.current)
        setSelected((current) => (current ? { ...current, currentVersionId: versionId } : current))
      await committed('Enabled version switched for new runs; accepted runs keep their version.')
    })
  const saveIdentity = () =>
    run(async () => {
      if (!selected) return
      await api.personalSkillIdentity({
        id: selected.id,
        ...identity,
        ...(identity.visibility === 'PRIVATE'
          ? { cacheToDisk: false }
          : disk !== 'KEEP'
            ? { cacheToDisk: disk === 'ON' }
            : {})
      })
      if (alive.current) {
        setSelected((current) => (current ? { ...current, ...identity } : current))
        setDisk('KEEP')
      }
      await committed('Skill settings saved.', true)
    })
  const cover = (file: File | undefined) =>
    run(async () => {
      if (!file || !selected) return
      if (
        !/^image\/(png|jpeg|gif|bmp|webp)$/.test(file.type) ||
        !file.size ||
        file.size > 20 * 1024 * 1024
      )
        throw new Error('Choose a JPG, PNG, GIF, BMP or WebP image up to 20 MiB')
      const result = await api.personalSkillCover(selected.id, file)
      if (alive.current)
        setSelected((current) => (current ? { ...current, iconUrl: result.url } : current))
      // Upload binds the cover on the server; don't discard unrelated identity or package edits.
      if (alive.current) {
        setNotice('Cover uploaded and bound; package and permissions are still checked on publish.')
        onChanged()
      }
    })
  const publishReason = busy
    ? 'Processing, please wait'
    : publishedDraft
      ? 'This draft is published, reload the edit draft'
      : !draft?.draftId
        ? 'Save the draft first'
        : dirty
          ? 'Save changes before publishing'
          : !versionCode.trim()
            ? 'Enter a new version number, e.g. 1.0.1'
            : undefined
  return (
    <section className="studio-personal-skill" aria-label="My Skills" aria-busy={busy}>
      {modalContext}
      <header className="studio-personal-skill__header">
        <div>
          <StudioIconGlyph name="skill" />
          <span>
            <strong>My Skills</strong>
            <small>Turn creative experience into reusable methods</small>
          </span>
        </div>
        <StudioCanvasTooltip title="Close My Skills">
          <button
            type="button"
            aria-label="Close My Skills"
            disabled={busy}
            onClick={() => void close()}
          >
            <StudioIconGlyph name="close" />
          </button>
        </StudioCanvasTooltip>
      </header>
      <div className="studio-personal-skill__layout">
        <aside className="studio-personal-skill__rail">
          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (!busy) {
                setKeyword(query.trim())
                setPage(1)
              }
            }}
          >
            <input
              aria-label="Search my Skills"
              disabled={busy}
              value={query}
              maxLength={100}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name or code"
            />
            <button type="submit" disabled={busy} aria-label="Search">
              Search
            </button>
          </form>
          <div className="studio-personal-skill__list" aria-busy={listLoading}>
            {items.map((item) => (
              <button
                type="button"
                key={item.id}
                disabled={busy}
                aria-current={selected?.id === item.id ? 'page' : undefined}
                onClick={() => void choose(item)}
              >
                <StudioIconGlyph name="skill" />
                <span>
                  <strong>{item.name}</strong>
                  <small>
                    {item.visibility === 'PUBLIC' ? 'Public' : 'Only me'} ·{' '}
                    {item.status === '1'
                      ? 'Disabled'
                      : item.currentVersionId
                        ? 'Has enabled version'
                        : 'Not enabled yet'}
                  </small>
                </span>
              </button>
            ))}
            {!items.length && !listLoading ? <p>No Skills yet; create one from the agent chat.</p> : null}
          </div>
          <div className="studio-skill-pagination">
            <button
              type="button"
              disabled={page <= 1 || busy}
              onClick={() => setPage((value) => value - 1)}
            >
              Previous
            </button>
            <span>
              {page} / {Math.max(1, Math.ceil(total / 50))}
            </span>
            <button
              type="button"
              disabled={page * 50 >= total || busy}
              onClick={() => setPage((value) => value + 1)}
            >
              Next
            </button>
          </div>
        </aside>
        <main className="studio-personal-skill__main">
          <div className="studio-skill-feedback" aria-live="polite">
            {error ? (
              <p role="alert">
                {error}
                <button type="button" disabled={busy} onClick={() => void run(refresh)}>
                  Reload list
                </button>
              </p>
            ) : null}
            {notice ? <p>{notice}</p> : null}
          </div>
          {selected && draft ? (
            <>
              <div className="studio-skill-heading">
                <div>
                  <h2>{selected.name}</h2>
                  <small>
                    {selected.skillCode} · {dirty ? 'Unsaved changes' : 'Draft synced'}
                  </small>
                </div>
                <div className="studio-skill-tabs" role="tablist" aria-label="Content">
                  {(
                    [
                      ['files', ' file'],
                      ['versions', 'Version'],
                      ['identity', 'Presentation and visibility']
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      type="button"
                      key={key}
                      role="tab"
                      aria-selected={tab === key}
                      onClick={() => setTab(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {tab === 'files' ? (
                <StudioSkillDraftEditor
                  key={selected.id + ':' + (draft.baseVersionId || '')}
                  draft={draft}
                  disabled={busy || publishedDraft}
                  models={models}
                  onChange={(value) => {
                    setDraft(value)
                    setValidation(null)
                  }}
                />
              ) : tab === 'versions' ? (
                <div className="studio-skill-versions">
                  <p>Publishing saves a released version; enabling decides the next run. Current tasks aren't affected.</p>
                  {versions.map((version) => (
                    <article key={version.id}>
                      <span>
                        <strong>{version.versionCode}</strong>
                        <small>
                          {['PRIVATE', 'PUBLISHED'].includes(version.publishStatus || '')
                            ? 'Released versions'
                            : version.publishStatus}{' '}
                          · {version.packageDigest?.slice(0, 16)}
                        </small>
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void choose(selected, version.id)}
                      >
                        Edit from this version
                      </button>
                      <button
                        type="button"
                        disabled={
                          busy || selected.currentVersionId === version.id || version.status === '1'
                        }
                        onClick={() => void activate(version.id)}
                      >
                        {selected.currentVersionId === version.id ? 'Enabled' : 'Enable this version'}
                      </button>
                    </article>
                  ))}
                  <div className="studio-skill-pagination">
                    <button
                      type="button"
                      disabled={busy || versionPage <= 1}
                      onClick={() =>
                        void run(async () => {
                          const result = await api.personalSkillVersions(
                            selected.id,
                            versionPage - 1
                          )
                          if (alive.current) {
                            setVersions(result.items)
                            setVersionPage((value) => value - 1)
                            setVersionTotal(result.total)
                          }
                        })
                      }
                    >
                      Previous
                    </button>
                    <span>{versionPage}</span>
                    <button
                      type="button"
                      disabled={busy || versionPage * 20 >= versionTotal}
                      onClick={() =>
                        void run(async () => {
                          const result = await api.personalSkillVersions(
                            selected.id,
                            versionPage + 1
                          )
                          if (alive.current) {
                            setVersions(result.items)
                            setVersionPage((value) => value + 1)
                            setVersionTotal(result.total)
                          }
                        })
                      }
                    >
                      Next
                    </button>
                  </div>
                </div>
              ) : (
                <div className="studio-skill-identity">
                  <div className="studio-skill-cover">
                    {selected.iconUrl ? (
                      <img src={selected.iconUrl} alt={`${selected.name} cover`} />
                    ) : (
                      <StudioIconGlyph name="skill" />
                    )}
                    <label>
                      Upload cover
                      <input
                        type="file"
                        aria-label="Upload Skill cover"
                        accept="image/png,image/jpeg,image/gif,image/bmp,image/webp"
                        disabled={busy}
                        onChange={(event) => {
                          const file = event.target.files?.[0]
                          event.target.value = ''
                          void cover(file)
                        }}
                      />
                    </label>
                    <small>Real image up to 20 MiB; required before going public.</small>
                  </div>
                  <label>
                    Chinese name
                    <input
                      disabled={busy}
                      value={identity.name}
                      maxLength={100}
                      onChange={(event) =>
                        setIdentity((current) => ({
                          ...current,
                          name: event.target.value
                        }))
                      }
                    />
                  </label>
                  <label>
                    About
                    <textarea
                      disabled={busy}
                      value={identity.description}
                      maxLength={1000}
                      onChange={(event) =>
                        setIdentity((current) => ({
                          ...current,
                          description: event.target.value
                        }))
                      }
                    />
                  </label>
                  <label className="studio-skill-switch">
                    <span>
                      <strong>Public Skill</strong>
                      <small>
                        {policyError ||
                          (allowPublic
                            ? 'Let others use the released content; dependencies and resources must pass permission checks.'
                            : 'The platform doesn\'t accept new public listings; existing public ones can be made private.')}
                      </small>
                    </span>
                    <StudioCanvasTooltip
                      title={
                        !allowPublic && identity.visibility !== 'PUBLIC'
                          ? 'Public listing not open'
                          : 'Changes visibility only; doesn\'t publish or enable versions'
                      }
                    >
                      <input
                        type="checkbox"
                        aria-label="Public Skill"
                        disabled={busy || (!allowPublic && identity.visibility !== 'PUBLIC')}
                        checked={identity.visibility === 'PUBLIC'}
                        onChange={(event) => {
                          setIdentity((current) => ({
                            ...current,
                            visibility: event.target.checked ? 'PUBLIC' : 'PRIVATE'
                          }))
                          setDisk('KEEP')
                        }}
                      />
                    </StudioCanvasTooltip>
                  </label>
                  <label className="studio-skill-switch">
                    <span>
                      <strong>Enable Skill</strong>
                      <small>Server checks dependencies before disabling; an enabled version is required to run.</small>
                    </span>
                    <input
                      type="checkbox"
                      aria-label="Enable Skill"
                      disabled={busy}
                      checked={identity.status === '0'}
                      onChange={(event) =>
                        setIdentity((current) => ({
                          ...current,
                          status: event.target.checked ? '0' : '1'
                        }))
                      }
                    />
                  </label>
                  {identity.visibility === 'PUBLIC' ? (
                    <label>
                      Public package caching
                      <StudioCanvasDropdownPopover
                        ariaLabel="Public package caching"
                        open={diskOpen && !busy}
                        onOpenChange={setDiskOpen}
                        items={[
                          { key: 'KEEP', label: 'Keep server setting' },
                          { key: 'ON', label: 'Allow disk caching' },
                          { key: 'OFF', label: 'Disable disk caching' }
                        ].map((item) => ({ ...item, disabled: busy }))}
                        activeKey={disk}
                        onSelect={setDisk}
                        trigger={
                          <button type="button" aria-label="Public package caching" disabled={busy}>
                            {disk === 'KEEP'
                              ? 'Keep server setting'
                              : disk === 'ON'
                                ? 'Allow disk caching'
                                : 'Disable disk caching'}
                          </button>
                        }
                      />
                    </label>
                  ) : null}
                  <button
                    type="button"
                    className="studio-skill-primary"
                    disabled={busy || !identityDirty || !identity.name.trim()}
                    onClick={() => void saveIdentity()}
                  >
                    Save presentation and visibility
                  </button>
                </div>
              )}
              {validation ? (
                <div className="studio-skill-validation" role="status">
                  <strong>{validation.valid ? 'Package check passed' : 'Fix package content first'}</strong>
                  {[...(validation.errors || []), ...(validation.warnings || [])].map(
                    (issue, i) => (
                      <p key={i}>
                        {issue.field}: {issue.message}
                      </p>
                    )
                  )}
                </div>
              ) : null}
              {tab === 'files' ? (
                <footer className="studio-skill-actions">
                  <span className="studio-skill-actions__hint">
                    {busy
                      ? 'Processing…'
                      : publishedDraft
                        ? 'Draft published; reselect the Skill to keep editing'
                        : 'Saving a draft doesn\'t replace the released version'}
                  </span>
                  <button type="button" disabled={busy} onClick={() => void validate()}>
                    Validate
                  </button>
                  <button
                    type="button"
                    className="studio-skill-primary"
                    disabled={busy || publishedDraft || !dirty}
                    onClick={() => void save()}
                  >
                    Save draft
                  </button>
                  <label>
                    Version
                    <input
                      aria-label="Version number"
                      disabled={busy}
                      placeholder="1.0.1"
                      value={versionCode}
                      onChange={(event) => setVersionCode(event.target.value)}
                    />
                  </label>
                  <StudioCanvasTooltip title={publishReason || 'Publish a new release; enable it afterwards'}>
                    <button
                      type="button"
                      disabled={busy || Boolean(publishReason)}
                      onClick={() => void publish()}
                    >
                      Publish version
                    </button>
                  </StudioCanvasTooltip>
                </footer>
              ) : null}
            </>
          ) : (
            <div className="studio-skill-welcome">
              <StudioIconGlyph name="skill" />
              <h2>Maintain your creative methods</h2>
              <p>Select a Skill on the left to edit files, versions and visibility.</p>
              <small>Create or import from the Skill "Create" entry in the agent chat.</small>
            </div>
          )}
        </main>
      </div>
    </section>
  )
}
