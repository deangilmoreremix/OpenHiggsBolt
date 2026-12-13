/* eslint-disable @typescript-eslint/no-explicit-any */
import { addVersionRemote, deleteVersionRemote, discardDraftRemote, fetchDraft, getVersionRemote, listVersionsRemote, saveDraftRemote } from '@/src/lib/landingPages/api.js'
import type { RemoteVersions } from './useVersions'

/** Server draft calls for one page, in the shape useAutosave takes. */
export const remoteDrafts = (pageId: string) => ({
  saveDraft: (p: { puck: any; title: string; baseUpdatedAt: string }) => saveDraftRemote(pageId, p),
  loadDraft: () => fetchDraft(pageId),
  discardDraft: () => discardDraftRemote(pageId),
})

/** Server version calls for one page, in the shape useVersions takes. */
export const remoteVersions = (pageId: string): RemoteVersions => ({
  list: async () => (await listVersionsRemote(pageId)).map((v: any) => ({ id: v.id, label: v.label, title: v.title, at: v.at })),
  add: (input) => addVersionRemote(pageId, input),
  get: (versionId) => getVersionRemote(pageId, versionId),
  remove: (versionId) => deleteVersionRemote(pageId, versionId),
})
