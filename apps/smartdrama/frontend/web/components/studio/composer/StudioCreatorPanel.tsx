'use client'

import { useEffect, useState } from 'react'
import { message } from 'antd'
import { canvasCreatorList, canvasCreatorPost, canvasCreatorVersionList, type CanvasCreatorKind } from '@/utils/business/canvasRuntime'
import { apiErrorMessage } from '@/utils/apiError'

type OwnDefinition = { id: string; skillCode?: string; agentCode?: string; name: string; status: '0' | '1'; currentVersionId?: string | null }
type OwnVersion = { id: string; versionCode: string; publishStatus?: string; isCurrent?: boolean }
type Draft = Record<string, unknown> & { draftId?: string; draftDigest?: string }
type Validation = { valid: boolean; draftDigest?: string; errors?: Array<{ field: string; message: string }>; warnings?: Array<{ field: string; message: string }> }

const SKILL_FIELDS = ['skillId', 'baseVersionId', 'modelCode', 'defaultModelCode', 'selectableModelCodes', 'systemPrompt', 'inputSchemaJson', 'outputSchemaJson', 'definitionJson', 'maxOutputTokens', 'contextWindowTokens', 'safetyMarginTokens', 'resources', 'relations']
const AGENT_FIELDS = ['agentId', 'baseVersionId', 'instruction', 'executorType', 'delegatedSkillCode', 'outputKind', 'defaultModelCode', 'selectableModelCodes', 'allowedSkillCodes', 'allowedToolCodes', 'maxSteps', 'maxTaskCount', 'maxDurationSeconds', 'maxEstimatedTokens', 'clarificationEnabled', 'steps']

function editablePayload(kind: CanvasCreatorKind, draft: Draft): Record<string, unknown> {
  const fields = kind === 'skill' ? SKILL_FIELDS : AGENT_FIELDS
  return Object.fromEntries(fields.filter((field) => draft[field] !== undefined).map((field) => [field, draft[field]]))
}

export function StudioCreatorPanel({ skillOnly = false }: { skillOnly?: boolean } = {}) {
  const [kind, setKind] = useState<CanvasCreatorKind>('skill')
  const [loading, setLoading] = useState(false)
  const [items, setItems] = useState<OwnDefinition[]>([])
  const [selected, setSelected] = useState<OwnDefinition | null>(null)
  const [versions, setVersions] = useState<OwnVersion[]>([])
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [draftText, setDraftText] = useState('')
  const [versionCode, setVersionCode] = useState('1.0.0')
  const [validation, setValidation] = useState<Validation | null>(null)
  const [dirty, setDirty] = useState(false)

  const loadList = async (targetKind = kind) => {
    setLoading(true)
    try {
      const result = await canvasCreatorList<OwnDefinition>(targetKind, { pageSize: 100 })
      setItems(result.items)
    } catch (error) { message.error(apiErrorMessage(error, 'Failed to load my capabilities')) }
    finally { setLoading(false) }
  }

  useEffect(() => {
    let active = true
    void canvasCreatorList<OwnDefinition>(kind, { pageSize: 100 })
      .then((result) => { if (active) setItems(result.items) })
      .catch((error) => message.error(apiErrorMessage(error, 'Failed to load my capabilities')))
    return () => { active = false }
  }, [kind])

  const selectDefinition = async (item: OwnDefinition) => {
    setSelected(item)
    setLoading(true)
    setValidation(null)
    try {
      const idKey = kind === 'skill' ? 'skillId' : 'agentId'
      const [detail, list] = await Promise.all([
        canvasCreatorPost<Draft>(kind, 'draft/detail', { [idKey]: item.id }),
        canvasCreatorVersionList<OwnVersion>(kind, item.id)
      ])
      setDraft(detail)
      setDraftText(JSON.stringify(editablePayload(kind, detail), null, 2))
      setVersions(list.items)
      setDirty(false)
    } catch (error) { message.error(apiErrorMessage(error, 'Failed to load drafts')) }
    finally { setLoading(false) }
  }

  const readPayload = () => {
    if (!selected) throw new Error('Choose a capability first')
    const parsed = JSON.parse(draftText) as Draft
    if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw new Error('Draft definition must be a JSON object')
    const idKey = kind === 'skill' ? 'skillId' : 'agentId'
    return { ...editablePayload(kind, parsed), [idKey]: selected.id }
  }

  const create = async () => {
    if (!code.trim() || !name.trim()) return message.warning('Enter code and name')
    setLoading(true)
    try {
      const created = await canvasCreatorPost<OwnDefinition>(kind, 'create', {
        [kind === 'skill' ? 'skillCode' : 'agentCode']: code.trim(), name: name.trim(),
        description: description.trim(), visibility: 'PRIVATE'
      })
      setCode(''); setName(''); setDescription('')
      await loadList()
      await selectDefinition(created)
      message.success('Private capability created')
    } catch (error) { message.error(apiErrorMessage(error, 'Failed to create')) }
    finally { setLoading(false) }
  }

  const validate = async () => {
    try {
      const result = await canvasCreatorPost<Validation>(kind, 'draft/validate', readPayload())
      setValidation(result)
      message[result.valid ? 'success' : 'warning'](result.valid ? 'Draft validated' : 'Draft has fields to fix')
    } catch (error) { message.error(apiErrorMessage(error, 'Draft validation failed')) }
  }

  const save = async () => {
    try {
      const result = await canvasCreatorPost<Draft>(kind, 'draft/save', {
        ...readPayload(), ...(draft?.draftId ? { draftId: draft.draftId, draftDigest: draft.draftDigest } : {})
      })
      setDraft(result)
      setDraftText(JSON.stringify(editablePayload(kind, result), null, 2))
      setDirty(false)
      setValidation(null)
      message.success('Draft saved')
    } catch (error) { message.error(apiErrorMessage(error, 'Failed to save draft')) }
  }

  const publish = async () => {
    if (!draft?.draftId || !draft.draftDigest || dirty) return message.warning('Save the draft first')
    try {
      await canvasCreatorPost(kind, 'draft/publish', { draftId: draft.draftId, draftDigest: draft.draftDigest, versionCode })
      message.success('Version published to private capabilities')
      if (selected) await selectDefinition(selected)
      await loadList()
    } catch (error) { message.error(apiErrorMessage(error, 'Publish failed')) }
  }

  const activate = async (versionId: string) => {
    if (!selected) return
    try {
      await canvasCreatorPost(kind, 'version/activate', {
        [kind === 'skill' ? 'skillId' : 'agentId']: selected.id,
        versionId,
        ...(selected.currentVersionId ? { expectedCurrentVersionId: selected.currentVersionId } : {})
      })
      message.success('Current version switched')
      await loadList()
      await selectDefinition({ ...selected, currentVersionId: versionId })
    } catch (error) { message.error(apiErrorMessage(error, 'Failed to switch version')) }
  }

  const toggleStatus = async () => {
    if (!selected) return
    const status = selected.status === '0' ? '1' : '0'
    try {
      await canvasCreatorPost(kind, 'status', { id: selected.id, status })
      setSelected({ ...selected, status })
      await loadList()
      message.success(status === '0' ? 'Enabled' : 'Disabled')
    } catch (error) { message.error(apiErrorMessage(error, 'Failed to change status')) }
  }

  const switchKind = (next: CanvasCreatorKind) => {
    setKind(next)
    setSelected(null)
    setDraft(null)
    setVersions([])
    setValidation(null)
  }

  return (
    <section className="studio-creator-workspace" aria-label={skillOnly ? 'My private Skills' : 'My private Agent / Skill'} aria-busy={loading}>
      <header className="studio-creator-workspace__intro">
        <div>
          <strong>{skillOnly ? 'My private Skills' : 'My private Agent / Skill'}</strong>
          <p>Visible only to you; after publishing a version it must still be added to a business group to appear in the catalog.</p>
        </div>
        {!skillOnly ? <div className="studio-runtime-workspace__segment" role="tablist" aria-label="Definition type">
          <button type="button" role="tab" aria-selected={kind === 'skill'} className={kind === 'skill' ? 'is-active' : ''} onClick={() => switchKind('skill')}>Skill</button>
          <button type="button" role="tab" aria-selected={kind === 'agent'} className={kind === 'agent' ? 'is-active' : ''} onClick={() => switchKind('agent')}>Agent</button>
        </div> : null}
      </header>
      <div className="studio-creator-workspace__create">
        <input aria-label="Capability code" placeholder="English code, e.g. my-writing-skill" value={code} onChange={(event) => setCode(event.target.value)} />
        <input aria-label="Capability name" placeholder="Name" value={name} onChange={(event) => setName(event.target.value)} />
        <input aria-label="Description" placeholder="Description (optional)" value={description} onChange={(event) => setDescription(event.target.value)} />
        <button type="button" className="studio-runtime-workspace__primary" disabled={loading} onClick={() => void create()}>Create</button>
      </div>
      <div className="studio-creator-workspace__layout">
        <aside className="studio-runtime-workspace__rail" aria-label="My capability list">
          {items.length ? items.map((item) => (
            <button
              key={item.id}
              type="button"
              className={selected?.id === item.id ? 'is-active' : ''}
              onClick={() => void selectDefinition(item)}
            >
              <strong>{item.name}</strong>
              <small>{item.skillCode || item.agentCode}</small>
            </button>
          )) : <p className="studio-runtime-workspace__empty">No private capabilities</p>}
        </aside>
        <div className="studio-creator-workspace__editor">
          {selected ? <>
            <div className="studio-creator-workspace__heading">
              <strong>{selected.name}</strong>
              <span className={`studio-runtime-workspace__status is-${selected.status === '0' ? 'ready' : 'idle'}`}>
                {selected.status === '0' ? 'Enable' : 'Disable'}
              </span>
              <button type="button" className="studio-runtime-workspace__ghost" onClick={() => void toggleStatus()}>
                {selected.status === '0' ? 'Disable' : 'Enable'}
              </button>
            </div>
            <p className="studio-runtime-workspace__hint">Edit draft fields per the server contract; save, validate, then publish a version.</p>
            <textarea
              aria-label="Draft definition JSON"
              className="studio-creator-workspace__json"
              value={draftText}
              onChange={(event) => { setDraftText(event.target.value); setDirty(true); setValidation(null) }}
              rows={13}
              spellCheck={false}
            />
            {validation?.errors?.length ? (
              <div className="studio-creator-workspace__errors" role="alert">
                {validation.errors.map((item, index) => <div key={`${item.field}-${index}`}>{item.field}: {item.message}</div>)}
              </div>
            ) : null}
            <div className="studio-creator-workspace__actions">
              <button type="button" className="studio-runtime-workspace__ghost" onClick={() => void validate()}>Validate</button>
              <button type="button" className="studio-runtime-workspace__primary" onClick={() => void save()}>Save draft</button>
              <input aria-label="Version" value={versionCode} onChange={(event) => setVersionCode(event.target.value)} />
              <button type="button" className="studio-runtime-workspace__ghost" disabled={!draft?.draftId || dirty} onClick={() => void publish()}>Publish version</button>
            </div>
            {versions.length ? (
              <div className="studio-creator-workspace__versions">
                <strong>Published versions</strong>
                {versions.map((version) => (
                  <div key={version.id}>
                    <span>{version.versionCode}{String(selected.currentVersionId) === String(version.id) ? ' · current' : ''}</span>
                    <button
                      type="button"
                      className="studio-runtime-workspace__ghost"
                      disabled={String(selected.currentVersionId) === String(version.id)}
                      onClick={() => void activate(version.id)}
                    >Set as current</button>
                  </div>
                ))}
              </div>
            ) : null}
          </> : (
            <p className="studio-runtime-workspace__empty">Select a capability on the left to edit drafts and versions.</p>
          )}
        </div>
      </div>
    </section>
  )
}
