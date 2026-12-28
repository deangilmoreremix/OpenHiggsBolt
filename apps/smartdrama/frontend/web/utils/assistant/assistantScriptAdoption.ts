import type { AssistantAdoptionAdapter, AssistantAdoptionTarget } from '~/types/assistant-artifact'
import { useCreationStore } from '~/stores/creation'
import { mainAssistantTransport } from '~/utils/business/assistant'
import { userScriptDetailByProject } from '~/utils/businessApi'
import { resolveStoryScriptEditorHtmlAfterApiLoad, storyScriptOriginalTextForApi } from '~/utils/htmlPlain'
import { flushStoryScriptAutoSave, getStoryScriptAutoSaveCoordinator, getStoryScriptServerBaseline, setStoryScriptServerBaseline } from '~/utils/storyScriptPersistence'

/** 仅适配当前已打开的剧本。服务端采用后先核验编辑器及基线，绝不把新手改当成旧快照覆盖。 */
export function createAssistantScriptAdoption(projectId: number, episodeId: number, afterRefresh?: () => Promise<void>): AssistantAdoptionAdapter {
  const context = { projectId, episodeId }
  const sameScope = () => {
    const state = useCreationStore.getState()
    return state.currentProjectId === projectId && (state.currentProjectType === 'movie' ? 0 : state.currentEpisodeId) === episodeId
  }
  const supports = (target: AssistantAdoptionTarget) => target.targetKind === 'SCRIPT'
    && target.targetObjectId === 'project:' + projectId + ':episode:' + episodeId
    && String(target.requiredContext.projectId) === String(projectId) && String(target.requiredContext.episodeId) === String(episodeId)
  return {
    supports,
    prepare: async (target) => {
      if (!supports(target) || !sameScope()) throw new Error('Target isn\'t the open script')
      const content = useCreationStore.getState().formData.storyScript.content
      const assertUnchanged = () => {
        if (!sameScope() || useCreationStore.getState().formData.storyScript.content !== content) throw new Error('Script changed; check again before adopting')
      }
      const result = await flushStoryScriptAutoSave(context)
      assertUnchanged()
      if (result === 'error' || result === 'conflict') throw new Error('Script not saved; handle editor prompts first')
      const baseline = getStoryScriptServerBaseline(context)
      if (storyScriptOriginalTextForApi(content) !== baseline.originalText) throw new Error('Edit not saved, retry later')
      return { context: {}, targetRevision: 'script:' + baseline.scriptId + ':v' + baseline.comicVersion + ':' + baseline.contentHash, assertUnchanged }
    },
    applied: async (result, command) => {
      if (result.status !== 'SUCCEEDED' || result.targetKind !== 'SCRIPT'
        || result.targetObjectId !== 'project:' + projectId + ':episode:' + episodeId) return
      if (!sameScope()) return 'Script adopted on server; page switched, view it in the target work.'
      const content = useCreationStore.getState().formData.storyScript.content
      const baseline = getStoryScriptServerBaseline(context)
      const baselineRevision = 'script:' + baseline.scriptId + ':v' + baseline.comicVersion + ':' + baseline.contentHash
      if (storyScriptOriginalTextForApi(content) !== baseline.originalText
        || (baselineRevision !== command.expectedTargetRevision && baselineRevision !== result.targetRevision)) {
        return 'Adopted on server; your new edits are kept, check the server version in the editor.'
      }
      const identity = mainAssistantTransport.identityKey()
      const row = await userScriptDetailByProject(context, { force: true })
      if (identity !== mainAssistantTransport.identityKey()) return
      if (!sameScope() || useCreationStore.getState().formData.storyScript.content !== content) return 'Adopted on server; edits made during reading are kept.'
      const revision = row ? 'script:' + row.id + ':v' + row.comicVersion + ':' + row.contentHash : ''
      if (!row || revision !== result.targetRevision) return 'Adopted, but target updated again; check editor history.'
      getStoryScriptAutoSaveCoordinator(context).updateContent(String(row.originalText ?? ''), false)
      setStoryScriptServerBaseline(context, row)
      useCreationStore.getState().updateFormData({ storyScript: { content: resolveStoryScriptEditorHtmlAfterApiLoad(String(row.originalText ?? ''), content) } })
      await afterRefresh?.()
      return 'Adopted into current script.'
    }
  }
}
