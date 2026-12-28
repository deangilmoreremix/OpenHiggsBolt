'use client'

import { message, Modal } from 'antd'
import {
  userAssetRpsCreate,
  userAssetRpsFormCreate,
  userAssetRpsUpdateForm,
  rpsRowToUserAssetRow
} from '~/utils/businessApi'
import { resolveStoryScriptSaveContext } from '~/utils/storyScriptSaveContext'
import {
  buildImagesFromAssetRow,
  getCharacterPrefix,
  getPropFormName,
  getPropFormPrefix,
  getPropName,
  getPropPrefix,
  getScenePrefix,
  reindexAssetIdMap,
  reindexFormGenerationStatusMap,
  reindexFormIdsByIndexMap
} from './scpRowUtils'
import { rpsDeleteOrphanFormsOnly, rpsDeleteSingleForm, rpsDeleteWholeAsset } from './useScpRpsOps'
import { createScpPropAssetCrudOps } from './scpPropAssetCrudOps'
import type { PendingFormCardItem, PropFormItem, ScpCtx } from './types'
import { saveRpsSettingPrompt } from './scpSettingPromptUtils'

export interface ScpPropCrudApi {
  addProp: () => Promise<void>
  removeProp: (idx: number) => void
  startEditPropName: (index: number, currentName: string) => void
  handlePropNameBlur: (index: number) => Promise<void>
  startEditPendingFormCardTitle: (card: PendingFormCardItem) => void
  handlePendingFormCardTitleBlur: (card: PendingFormCardItem) => Promise<void>
  handleEditPropFormSetting: (propIndex: number, formIndex: number) => void
  handleSavePropFormSetting: (content: string) => Promise<void>
  startEditPropFormName: (propIndex: number, formIndex: number, currentName: string) => void
  handlePropFormNameBlur: (propIndex: number, formIndex: number) => Promise<void>
  handleAddPropForm: (propIndex: number) => Promise<void>
  handleCopyPropForm: (propIndex: number, formIndex: number) => void
  handleDeletePropForm: (propIndex: number, formIndex: number) => void
}

export function useScpPropCrud(ctx: ScpCtx): ScpPropCrudApi {
  const {
    addProp,
    removeProp,
    startEditPropName,
    handlePropNameBlur,
    startEditPendingFormCardTitle,
    handlePendingFormCardTitleBlur
  } = createScpPropAssetCrudOps(ctx)

  const handleEditPropFormSetting = (propIndex: number, formIndex: number) => {
    const form = ctx.propForms.get()[propIndex]?.[formIndex]
    if (!form) {
      message.error('Form info missing, refresh and retry')
      return
    }
    const formId = ctx.propFormIdsByIndex.get()[propIndex]?.[formIndex]
    if (!form.setting) {
      const nextForms = { ...ctx.propForms.get() }
      nextForms[propIndex] = nextForms[propIndex].map((item, index) =>
        index === formIndex
          ? {
              ...item,
              setting: {
                content: '',
                isNew: true,
                ...(formId ? { formId } : {}),
                createSource: item.createSource ?? null
              }
            }
          : item
      )
      ctx.propForms.set(nextForms)
    }
    ctx.currentPropIndex.set(propIndex)
    ctx.currentPropSettingFormIndex.set(formIndex)
    ctx.showPropSettingModal.set(true)
  }

  const handleSavePropFormSetting = async (content: string) => {
    const propIndex = ctx.currentPropIndex.get()
    const formIndex = ctx.currentPropSettingFormIndex.get()
    const form = ctx.propForms.get()[propIndex]?.[formIndex]
    if (!form) return
    try {
      const updatedSetting = await saveRpsSettingPrompt(
        'prop',
        form.setting,
        content
      )
      const nextForms = { ...ctx.propForms.get() }
      nextForms[propIndex] = nextForms[propIndex].map((item, index) =>
        index === formIndex ? { ...item, setting: updatedSetting } : item
      )
      ctx.propForms.set(nextForms)
    } catch (e: unknown) {
      const err = e as { msg?: string; message?: string }
      message.error(err?.msg || err?.message || 'Failed to sync prop form prompt')
      return
    }
    ctx.showPropSettingModal.set(false)
    message.success('Prop form image setup saved and synced')
  }

  const startEditPropFormName = (propIndex: number, formIndex: number, currentName: string) => {
    ctx.editingPropFormIndex.set(`${propIndex}-${formIndex}`)
    ctx.editingPropFormName.set(getPropFormName(currentName))
  }

  const handlePropFormNameBlur = async (propIndex: number, formIndex: number) => {
    if (
      ctx.editingPropFormIndex.get() !== `${propIndex}-${formIndex}` ||
      !ctx.editingPropFormName.get().trim()
    ) {
      ctx.editingPropFormIndex.set(null)
      ctx.editingPropFormName.set('')
      return
    }
    const prev = ctx.propForms.get()[propIndex][formIndex].name
    const prefix = getPropFormPrefix(prev)
    const newName = prefix
      ? `${prefix} ${ctx.editingPropFormName.get().trim()}`
      : ctx.editingPropFormName.get().trim()
    if (newName === prev) {
      ctx.editingPropFormIndex.set(null)
      ctx.editingPropFormName.set('')
      return
    }

    const assetId = ctx.propAssetIds.get()[propIndex]
    if (assetId != null) {
      const formId = ctx.ensureFormIdForRpsUpdate('prop', propIndex, formIndex)
      if (formId == null) {
        message.error(
          'Cannot sync form name: first upload, import or AI-generate an image in "Edit form image" to create the form'
        )
        ctx.editingPropFormIndex.set(null)
        ctx.editingPropFormName.set('')
        return
      }
      try {
        await userAssetRpsUpdateForm({ id: formId, name: newName })
      } catch (e: unknown) {
        const err = e as { msg?: string; message?: string }
        message.error(err?.msg || err?.message || 'Failed to sync form name')
        ctx.editingPropFormIndex.set(null)
        ctx.editingPropFormName.set('')
        return
      }
    }

    const nextForms = { ...ctx.propForms.get() }
    nextForms[propIndex] = nextForms[propIndex].map((f, i) =>
      i === formIndex ? { ...f, name: newName } : f
    )
    ctx.propForms.set(nextForms)
    message.success(assetId != null ? 'Form name updated' : 'Form name updated (local only)')
    ctx.editingPropFormIndex.set(null)
    ctx.editingPropFormName.set('')
  }

  const handleAddPropForm = async (propIndex: number) => {
    const curForms = ctx.propForms.get()[propIndex] ?? []
    const formCount = curForms.length + 1
    const formName = `Form ${formCount}: Untitled`
    const aid = ctx.propAssetIds.get()[propIndex]
    if (aid != null && Number.isFinite(Number(aid))) {
      const saveCtx = await resolveStoryScriptSaveContext(ctx.store(), ctx.route())
      if (saveCtx) {
        try {
          const row = await userAssetRpsFormCreate({
            projectId: saveCtx.projectId,
            episodeId: saveCtx.episodeId,
            assetId: Number(aid),
            imageUrl: '',
            name: formName,
            sourceType: 'official'
          })
          ctx.applyRpsRowFormIds('prop', propIndex, row)
          if (aid != null) await ctx.syncAssetFormIdsFromServer('prop', propIndex, Number(aid), row)
        } catch (e: unknown) {
          const err = e as { msg?: string; message?: string }
          message.error(err?.msg || err?.message || 'Failed to add form')
          return
        }
      }
    }
    const fi = (ctx.propForms.get()[propIndex] ?? []).length
    ctx.propForms.set({
      ...ctx.propForms.get(),
      [propIndex]: [
        ...(ctx.propForms.get()[propIndex] ?? []),
        {
          name: formName,
          canAutoGenerateImage: false,
          createSource: 'manual',
          setting: {
            content: '',
            isNew: true,
            ...(ctx.propFormIdsByIndex.get()[propIndex]?.[fi]
              ? { formId: ctx.propFormIdsByIndex.get()[propIndex]![fi] }
              : {}),
            createSource: 'manual'
          }
        }
      ]
    })
    const formKey = `${propIndex}-${fi}`
    ctx.propFormGenerationStatus.set({ ...ctx.propFormGenerationStatus.get(), [formKey]: 'idle' })
    ctx.store().setPropFormGenerationStatus(formKey, 'idle')
    message.success('Form added')
  }

  const handleCopyPropForm = (propIndex: number, formIndex: number) => {
    const form = ctx.propForms.get()[propIndex][formIndex]
    const newForm = {
      name: form.name.replace(/形态\d+/, () => {
        return `Form ${ctx.propForms.get()[propIndex].length + 1}`
      }),
      canAutoGenerateImage: false,
      createSource: 'manual',
      setting: { content: form.setting?.content || '', isNew: true, createSource: 'manual' }
    }
    ctx.propForms.set({
      ...ctx.propForms.get(),
      [propIndex]: [...ctx.propForms.get()[propIndex], newForm]
    })
    message.success('Form duplicated')
  }

  const handleDeletePropForm = (propIndex: number, formIndex: number) => {
    Modal.confirm({
      title: 'Delete form?',
      content: 'This cannot be undone.',
      okText: 'Delete',
      okType: 'danger',
      cancelText: 'Cancel',
      onOk: async () => {
        const aid = ctx.propAssetIds.get()[propIndex]
        const formIds = ctx.propFormIdsByIndex.get()[propIndex] ?? []
        const fid = formIds[formIndex]
        try {
          if (aid != null && fid != null) {
            await rpsDeleteSingleForm(aid, fid)
          } else if (aid != null) {
            message.warning('Server form ID not found; removed from the UI only')
          }
        } catch (e: unknown) {
          const err = e as { msg?: string; message?: string }
          message.error(err?.msg || err?.message || 'Failed to delete form')
          throw e
        }

        const nextList = [...ctx.propForms.get()[propIndex]]
        nextList.splice(formIndex, 1)
        const renamed = nextList.map((form, index) => {
          const match = form.name.match(/^(形态\d+):\s*(.+)$/)
          if (match) {
            return { ...form, name: `Form ${index + 1}: ${match[2]}` }
          }
          return form
        })
        ctx.propForms.set({ ...ctx.propForms.get(), [propIndex]: renamed })

        const newIds = [...formIds]
        newIds.splice(formIndex, 1)
        ctx.propFormIdsByIndex.set({ ...ctx.propFormIdsByIndex.get(), [propIndex]: newIds })

        const next: Record<string, any[]> = {}
        for (const k of Object.keys(ctx.propFormImages.get())) {
          const [c, f] = k.split('-').map(Number)
          if (c !== propIndex) {
            next[k] = ctx.propFormImages.get()[k]
          } else if (f === formIndex) {
            continue
          } else if (f > formIndex) {
            next[`${c}-${f - 1}`] = ctx.propFormImages.get()[k]
          } else {
            next[k] = ctx.propFormImages.get()[k]
          }
        }
        ctx.propFormImages.set(next)

        message.success('Form deleted')
      }
    })
  }

  return {
    addProp,
    removeProp,
    startEditPropName,
    handlePropNameBlur,
    startEditPendingFormCardTitle,
    handlePendingFormCardTitleBlur,
    handleEditPropFormSetting,
    handleSavePropFormSetting,
    startEditPropFormName,
    handlePropFormNameBlur,
    handleAddPropForm,
    handleCopyPropForm,
    handleDeletePropForm
  }
}
