import type { AssistantSeriesEditorAdapter } from '../../types/assistant-series'
import { useCreationStore } from '~/stores/creation'
import { mainAssistantTransport } from '~/utils/business/assistant'
import { createAssistantScriptAdoption } from '~/utils/assistant/assistantScriptAdoption'
import { storyScriptOriginalTextForApi } from '~/utils/htmlPlain'
import { flushStoryScriptAutoSave, getStoryScriptServerBaseline } from '~/utils/storyScriptPersistence'
import { userEpisodePage } from '~/utils/business/project'
import { coordinateAssistantRequest } from '~/utils/assistant/assistantRequestCoordinator'

/** Project-scope batch adoption only flushes/refreshes an actually opened, explicitly selected target. */
export function createAssistantMainSeries(projectId: number): AssistantSeriesEditorAdapter {
  if (!Number.isSafeInteger(projectId) || projectId < 1) throw new Error('Invalid project identity')
  return {
    projectId: String(projectId),
    episodes: async (page) => {
      if (!Number.isSafeInteger(page) || page < 1) throw new Error('Invalid episode paging')
      const identity = mainAssistantTransport.identityKey(), body = { projectId, pageNum: page, pageSize: 50 }
      return coordinateAssistantRequest({ key: 'MAIN:' + identity + ':series-episodes:' + projectId + ':' + page, body, cacheMs: 0, execute: async () => {
        const result = await userEpisodePage(body)
        if (identity !== mainAssistantTransport.identityKey()) throw new Error('Sign-in changed')
        const items = result.rows.map(row => {
          // Existing episode API uses JSON numbers; unsafe integers cannot be repaired client-side.
          if (!Number.isSafeInteger(row.id) || row.id < 1 || row.projectId !== projectId || !Number.isSafeInteger(row.episodeNo) || Number(row.episodeNo) < 1) throw new Error('Episode identity or order unreadable')
          return { episodeId: String(row.id), episodeNo: row.episodeNo!, title: String(row.comicTitle || '') }
        })
        if (result.hasMore && !items.length) throw new Error('Episode paging didn\'t advance')
        return { items, nextPage: result.hasMore ? page + 1 : null }
      } })
    },
    prepare: async (request) => {
      const initial = useCreationStore.getState(), identity = mainAssistantTransport.identityKey()
      if (initial.currentProjectId !== projectId || initial.currentProjectType !== 'series') throw new Error('Open the matching episode project first')
      const episodeId = initial.currentEpisodeId, content = initial.formData.storyScript.content
      const assertUnchanged = () => {
        const current = useCreationStore.getState()
        if (identity !== mainAssistantTransport.identityKey() || current.currentProjectId !== projectId || current.currentProjectType !== 'series'
          || current.currentEpisodeId !== episodeId || current.formData.storyScript.content !== content) throw new Error('Content or episode changed, preview again')
      }
      const targetRevisions: Record<string, string> = {}
      if (request.mode === 'UPDATE_EXISTING' && episodeId && request.items.some(item => item.episodeId === String(episodeId))) {
        const context = { projectId, episodeId }
        const saved = await flushStoryScriptAutoSave(context)
        assertUnchanged()
        if (saved === 'error' || saved === 'conflict') throw new Error('Edit not saved; resolve the conflict first')
        const baseline = getStoryScriptServerBaseline(context)
        if (storyScriptOriginalTextForApi(content) !== baseline.originalText || !Number.isSafeInteger(baseline.scriptId) || !Number.isSafeInteger(baseline.comicVersion)) throw new Error('Script lacks a reliable saved version')
        targetRevisions[String(episodeId)] = 'script:' + baseline.scriptId + ':v' + baseline.comicVersion + ':' + baseline.contentHash
      }
      return { assertUnchanged, targetRevisions }
    },
    applied: async (receipt) => {
      const current = useCreationStore.getState()
      if (receipt.projectId !== String(projectId) || current.currentProjectId !== projectId || current.currentProjectType !== 'series') return 'Batch adoption saved; view in the project.'
      const target = receipt.items.find(item => item.episodeId === String(current.currentEpisodeId))
      if (!target || !current.currentEpisodeId) return 'Batch adoption saved; see new or updated episodes in the episode list.'
      return createAssistantScriptAdoption(projectId, current.currentEpisodeId).applied({
        adoptionId: target.adoptionId, artifactId: target.artifactId, targetKind: 'SCRIPT', targetObjectId: target.targetObjectId,
        targetRevision: target.targetRevision, status: 'SUCCEEDED', receipt: { ...target }
      }, { expectedTargetRevision: target.previousTargetRevision })
    }
  }
}
