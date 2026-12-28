'use client'

import { userVoiceSample } from '~/utils/business/voice'
import { message, Modal } from 'antd'
import {
  userAssetRpsCreate,
  userAssetRpsFormCreate,
  userAssetRpsUpdateForm,
  userRoleVoiceBind,
  rpsRowToUserAssetRow
} from '~/utils/businessApi'
import { resolveStoryScriptSaveContext } from '~/utils/storyScriptSaveContext'
import {
  applyVoiceFieldsToCharacterForms,
  roleVoiceBindingToFormFields
} from '~/utils/characterVoiceBinding'
import {
  buildImagesFromAssetRow,
  getCharacterName,
  getCharacterPrefix,
  getFormName,
  getFormPrefix,
  reindexAssetIdMap,
  reindexFormGenerationStatusMap,
  reindexFormIdsByIndexMap
} from './scpRowUtils'
import { rpsDeleteOrphanFormsOnly, rpsDeleteSingleForm, rpsDeleteWholeAsset } from './useScpRpsOps'
import { createScpCharacterAssetCrudOps } from './scpCharacterAssetCrudOps'
import type { CharacterFormItem, ScpCtx } from './types'
import { saveRpsSettingPrompt } from './scpSettingPromptUtils'

export interface ScpCharacterCrudApi {
  addCharacter: () => Promise<void>
  removeCharacter: (idx: number) => void
  startEditCharacterName: (index: number, currentName: string) => void
  handleCharacterNameBlur: (index: number) => Promise<void>
  handleEditCharacterFormSetting: (characterIndex: number, formIndex: number) => void
  handleSaveCharacterFormSetting: (content: string) => Promise<void>
  startEditFormName: (characterIndex: number, formIndex: number, currentName: string) => void
  handleFormNameBlur: (characterIndex: number, formIndex: number) => Promise<void>
  handleAddCharacterForm: (characterIndex: number) => Promise<void>
  handleCopyCharacterForm: (characterIndex: number, formIndex: number) => void
  handleDeleteCharacterForm: (characterIndex: number, formIndex: number) => void
  openVoiceTimbrePicker: (characterIndex: number, formIndex: number) => void
  stopVoicePreview: () => void
  handleVoiceTimbreConfirm: (payload: {
    name: string
    avatarUrl: string
    id: string
    previewUrl: string
    voiceLibraryId?: number
    personalAudioAssetId?: string
  }) => Promise<void>
  toggleVoicePreview: (characterIndex: number, formIndex: number) => Promise<void>
  handleVoicePreviewEnded: () => void
  handleVoicePreviewPaused: () => void
}

export function useScpCharacterCrud(ctx: ScpCtx): ScpCharacterCrudApi {
  const {
    addCharacter,
    removeCharacter,
    startEditCharacterName,
    handleCharacterNameBlur
  } = createScpCharacterAssetCrudOps(ctx)

  const handleEditCharacterFormSetting = (characterIndex: number, formIndex: number) => {
    const form = ctx.characterForms.get()[characterIndex]?.[formIndex]
    if (!form) {
      message.error('Form info missing, refresh and retry')
      return
    }
    const formId = ctx.characterFormIdsByIndex.get()[characterIndex]?.[formIndex]
    if (!form.setting) {
      const nextForms = { ...ctx.characterForms.get() }
      nextForms[characterIndex] = nextForms[characterIndex].map((item, index) =>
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
      ctx.characterForms.set(nextForms)
    }
    ctx.currentCharacterIndex.set(characterIndex)
    ctx.currentCharacterSettingFormIndex.set(formIndex)
    ctx.showCharacterSettingModal.set(true)
  }

  const handleSaveCharacterFormSetting = async (content: string) => {
    const characterIndex = ctx.currentCharacterIndex.get()
    const formIndex = ctx.currentCharacterSettingFormIndex.get()
    const form = ctx.characterForms.get()[characterIndex]?.[formIndex]
    if (!form) return
    try {
      const updatedSetting = await saveRpsSettingPrompt(
        'character',
        form.setting,
        content
      )
      const nextForms = { ...ctx.characterForms.get() }
      nextForms[characterIndex] = nextForms[characterIndex].map((item, index) =>
        index === formIndex ? { ...item, setting: updatedSetting } : item
      )
      ctx.characterForms.set(nextForms)
    } catch (e: unknown) {
      const err = e as { msg?: string; message?: string }
      message.error(err?.msg || err?.message || 'Failed to sync character form prompt')
      return
    }
    ctx.showCharacterSettingModal.set(false)
    message.success('Character form image setup saved and synced')
  }

  const startEditFormName = (characterIndex: number, formIndex: number, currentName: string) => {
    ctx.editingFormIndex.set(`${characterIndex}-${formIndex}`)
    ctx.editingFormName.set(getFormName(currentName))
  }

  const handleFormNameBlur = async (characterIndex: number, formIndex: number) => {
    if (
      ctx.editingFormIndex.get() !== `${characterIndex}-${formIndex}` ||
      !ctx.editingFormName.get().trim()
    ) {
      ctx.editingFormIndex.set(null)
      ctx.editingFormName.set('')
      return
    }
    const prev = ctx.characterForms.get()[characterIndex][formIndex].name
    const prefix = getFormPrefix(prev)
    const newName = prefix
      ? `${prefix} ${ctx.editingFormName.get().trim()}`
      : ctx.editingFormName.get().trim()
    if (newName === prev) {
      ctx.editingFormIndex.set(null)
      ctx.editingFormName.set('')
      return
    }

    const assetId = ctx.characterAssetIds.get()[characterIndex]
    if (assetId != null) {
      const formId = ctx.ensureFormIdForRpsUpdate('character', characterIndex, formIndex)
      if (formId == null) {
        message.error(
          'Cannot sync form name: first upload, import or AI-generate an image in "Edit form image" to create the form'
        )
        ctx.editingFormIndex.set(null)
        ctx.editingFormName.set('')
        return
      }
      try {
        await userAssetRpsUpdateForm({ id: formId, name: newName })
      } catch (e: unknown) {
        const err = e as { msg?: string; message?: string }
        message.error(err?.msg || err?.message || 'Failed to sync form name')
        ctx.editingFormIndex.set(null)
        ctx.editingFormName.set('')
        return
      }
    }

    const nextForms = { ...ctx.characterForms.get() }
    nextForms[characterIndex] = nextForms[characterIndex].map((f, i) =>
      i === formIndex ? { ...f, name: newName } : f
    )
    ctx.characterForms.set(nextForms)
    message.success(assetId != null ? 'Form name updated' : 'Form name updated (local only)')
    ctx.editingFormIndex.set(null)
    ctx.editingFormName.set('')
  }

  const handleAddCharacterForm = async (characterIndex: number) => {
    const curForms = ctx.characterForms.get()[characterIndex] ?? []
    const formCount = curForms.length + 1
    const formName = `Form ${formCount}: Untitled`
    const aid = ctx.characterAssetIds.get()[characterIndex]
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
          ctx.applyRpsRowFormIds('character', characterIndex, row)
          if (aid != null)
            await ctx.syncAssetFormIdsFromServer('character', characterIndex, Number(aid), row)
        } catch (e: unknown) {
          const err = e as { msg?: string; message?: string }
          message.error(err?.msg || err?.message || 'Failed to add form')
          return
        }
      }
    }
    const fi = (ctx.characterForms.get()[characterIndex] ?? []).length
    ctx.characterForms.set({
      ...ctx.characterForms.get(),
      [characterIndex]: [
        ...(ctx.characterForms.get()[characterIndex] ?? []),
        {
          name: formName,
          voiceover: undefined,
          voiceoverId: undefined,
          voiceoverAvatarUrl: undefined,
          voiceoverPreviewUrl: undefined,
          canAutoGenerateImage: false,
          createSource: 'manual',
          setting: {
            content: '',
            isNew: true,
            ...(ctx.characterFormIdsByIndex.get()[characterIndex]?.[fi]
              ? { formId: ctx.characterFormIdsByIndex.get()[characterIndex]![fi] }
              : {}),
            createSource: 'manual'
          }
        }
      ]
    })
    const formKey = `${characterIndex}-${fi}`
    ctx.characterFormGenerationStatus.set({
      ...ctx.characterFormGenerationStatus.get(),
      [formKey]: 'idle'
    })
    ctx.store().setCharacterFormGenerationStatus(formKey, 'idle')
    message.success('Form added')
  }

  const handleCopyCharacterForm = (characterIndex: number, formIndex: number) => {
    const form = ctx.characterForms.get()[characterIndex][formIndex]
    const newForm = {
      name: form.name.replace(/形态\d+/, () => {
        return `Form ${ctx.characterForms.get()[characterIndex].length + 1}`
      }),
      voiceover: form.voiceover,
      voiceoverId: form.voiceoverId,
      voiceoverAvatarUrl: form.voiceoverAvatarUrl,
      voiceoverPreviewUrl: form.voiceoverPreviewUrl,
      canAutoGenerateImage: false,
      createSource: 'manual',
      setting: { content: form.setting?.content || '', isNew: true, createSource: 'manual' }
    }
    ctx.characterForms.set({
      ...ctx.characterForms.get(),
      [characterIndex]: [...ctx.characterForms.get()[characterIndex], newForm]
    })
    message.success('Form duplicated')
  }

  const handleDeleteCharacterForm = (characterIndex: number, formIndex: number) => {
    Modal.confirm({
      title: 'Delete form?',
      content: 'This cannot be undone.',
      okText: 'Delete',
      okType: 'danger',
      cancelText: 'Cancel',
      onOk: async () => {
        const aid = ctx.characterAssetIds.get()[characterIndex]
        const formIds = ctx.characterFormIdsByIndex.get()[characterIndex] ?? []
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

        const nextList = [...ctx.characterForms.get()[characterIndex]]
        nextList.splice(formIndex, 1)
        const renamed = nextList.map((form, index) => {
          const match = form.name.match(/^(形态\d+):\s*(.+)$/)
          if (match) {
            return { ...form, name: `Form ${index + 1}: ${match[2]}` }
          }
          return form
        })
        ctx.characterForms.set({ ...ctx.characterForms.get(), [characterIndex]: renamed })

        const newIds = [...formIds]
        newIds.splice(formIndex, 1)
        ctx.characterFormIdsByIndex.set({
          ...ctx.characterFormIdsByIndex.get(),
          [characterIndex]: newIds
        })

        const next: Record<string, any[]> = {}
        for (const k of Object.keys(ctx.characterFormImages.get())) {
          const [c, f] = k.split('-').map(Number)
          if (c !== characterIndex) {
            next[k] = ctx.characterFormImages.get()[k]
          } else if (f === formIndex) {
            continue
          } else if (f > formIndex) {
            next[`${c}-${f - 1}`] = ctx.characterFormImages.get()[k]
          } else {
            next[k] = ctx.characterFormImages.get()[k]
          }
        }
        ctx.characterFormImages.set(next)

        message.success('Form deleted')
      }
    })
  }

  const openVoiceTimbrePicker = (characterIndex: number, formIndex: number) => {
    const form = ctx.characterForms.get()[characterIndex]?.[formIndex]
    if (!form) return
    ctx.currentVoiceCharacterIndex.set(characterIndex)
    ctx.currentVoiceFormIndex.set(formIndex)
    ctx.voicePickerInitialName.set(form.voiceover || '')
    ctx.showVoiceTimbrePickerModal.set(true)
  }

  const stopVoicePreview = () => {
    const audio = ctx.voicePreviewAudioRef.current
    if (audio) {
      audio.pause()
      audio.src = ''
    }
    ctx.playingVoicePreviewKey.set(null)
  }

  const handleVoiceTimbreConfirm = async (payload: {
    name: string
    avatarUrl: string
    id: string
    previewUrl: string
    voiceLibraryId?: number
    personalAudioAssetId?: string
  }) => {
    const characterIndex = ctx.currentVoiceCharacterIndex.get()
    const formIndex = ctx.currentVoiceFormIndex.get()
    const forms = ctx.characterForms.get()[characterIndex]
    const targetForm = forms?.[formIndex]
    if (!targetForm || !forms?.length) return

    const localVoiceFields = roleVoiceBindingToFormFields({
      voiceLibraryId: payload.voiceLibraryId ?? Number(payload.id),
      personalAudioAssetId: payload.personalAudioAssetId,
      voiceName: payload.name,
      avatarUrl: payload.avatarUrl,
      sampleUrl: payload.previewUrl
    })
    stopVoicePreview()

    const assetId = ctx.characterAssetIds.get()[characterIndex]
    const voiceLibraryId = payload.voiceLibraryId ?? Number(payload.id)
    if (assetId == null || !Number.isFinite(Number(assetId))) {
      if (payload.personalAudioAssetId) {
        message.warning('Save the character before binding a personal voice')
        return
      }
      applyVoiceFieldsToCharacterForms(forms, localVoiceFields)
      // 原地写入 forms 后强制触发渲染（Vue 深响应式的 React 等价）
      ctx.characterForms.set({ ...ctx.characterForms.get() })
      message.success(`Voice selected: ${payload.name}`)
      message.warning('Character not synced to server; voice may be lost after refresh')
      return
    }
    if (!payload.personalAudioAssetId && (!Number.isFinite(voiceLibraryId) || voiceLibraryId <= 0)) {
      message.error('Invalid voice ID')
      return
    }

    try {
      const binding = await userRoleVoiceBind({
        assetId: Number(assetId),
        ...(payload.personalAudioAssetId
          ? { personalAudioAssetId: payload.personalAudioAssetId }
          : { voiceLibraryId })
      })
      const voiceFields = roleVoiceBindingToFormFields(binding)
      applyVoiceFieldsToCharacterForms(forms, voiceFields)
      // 原地写入 forms 后强制触发渲染（Vue 深响应式的 React 等价）
      ctx.characterForms.set({ ...ctx.characterForms.get() })
      message.success(`Voice selected: ${voiceFields.voiceover || payload.name}`)
    } catch (e: unknown) {
      const err = e as { msg?: string; message?: string }
      message.error(err?.msg || err?.message || 'Failed to bind voice')
    }
  }

  const toggleVoicePreview = async (characterIndex: number, formIndex: number) => {
    const form = ctx.characterForms.get()[characterIndex]?.[formIndex]
    if (!form?.voiceover) return
    let previewUrl = String(form.voiceoverPreviewUrl || '').trim()
    const voiceId = Number(form.voiceoverId)
    if (!previewUrl && Number.isFinite(voiceId) && voiceId > 0) {
      try {
        previewUrl = await userVoiceSample(voiceId)
      } catch (error: unknown) {
        message.error((error as { msg?: string; message?: string })?.msg || (error as Error)?.message || 'Preview failed')
        return
      }
      form.voiceoverPreviewUrl = previewUrl
    }
    if (!previewUrl) {
      message.warning('This voice has no preview audio')
      return
    }
    const key = `${characterIndex}-${formIndex}`
    const audio = ctx.voicePreviewAudioRef.current
    if (!audio) return

    if (ctx.playingVoicePreviewKey.get() === key) {
      stopVoicePreview()
      return
    }

    stopVoicePreview()
    ctx.playingVoicePreviewKey.set(key)
    audio.src = previewUrl
    try {
      await audio.play()
    } catch {
      ctx.playingVoicePreviewKey.set(null)
      message.warning('Preview failed, please try again later')
    }
  }

  const handleVoicePreviewEnded = () => {
    ctx.playingVoicePreviewKey.set(null)
  }

  const handleVoicePreviewPaused = () => {
    const audio = ctx.voicePreviewAudioRef.current
    if (!audio || audio.ended) return
    if (!audio.src) ctx.playingVoicePreviewKey.set(null)
  }

  return {
    addCharacter,
    removeCharacter,
    startEditCharacterName,
    handleCharacterNameBlur,
    handleEditCharacterFormSetting,
    handleSaveCharacterFormSetting,
    startEditFormName,
    handleFormNameBlur,
    handleAddCharacterForm,
    handleCopyCharacterForm,
    handleDeleteCharacterForm,
    openVoiceTimbrePicker,
    stopVoicePreview,
    handleVoiceTimbreConfirm,
    toggleVoicePreview,
    handleVoicePreviewEnded,
    handleVoicePreviewPaused
  }
}
