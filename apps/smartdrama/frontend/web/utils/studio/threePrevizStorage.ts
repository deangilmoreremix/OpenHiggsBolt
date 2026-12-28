import type { DirectorSceneData } from '@/types/studio'
import { packThreePrevizAssets, unpackThreePrevizAssets } from './threePrevizDocument'

export interface ThreePrevizLocalRecord {
  key: string
  revision: number
  scene: DirectorSceneData
  savedAt: string
  assetPool?: string[]
  preparedScene?: Record<string, unknown>
  canvasBase?: string
}

export class ThreePrevizLocalConflict extends Error {
  constructor() { super('Saved in another window. Edit kept; export and reopen.') }
}

export function threePrevizStorageKey(owner: string, scope: string, sceneId: string) {
  if (!owner || !scope || !sceneId) throw new Error('Previz account or canvas not ready')
  return JSON.stringify([owner, scope, sceneId])
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('aid-three-previz-v1', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('scenes', { keyPath: 'key' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(new Error('Can\'t open local previz library'))
    request.onblocked = () => reject(new Error('Previz library held by old window; close it'))
  })
}

export async function readThreePrevizLocal(key: string): Promise<ThreePrevizLocalRecord | undefined> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('scenes', 'readonly')
    const request = transaction.objectStore('scenes').get(key)
    transaction.oncomplete = () => {
      db.close()
      try {
        const record = request.result as ThreePrevizLocalRecord | undefined
        resolve(record ? { ...record, scene: unpackThreePrevizAssets(record.scene, record.assetPool), assetPool: undefined } : undefined)
      } catch (error) { reject(error) }
    }
    transaction.onerror = () => { db.close(); reject(new Error('Failed to read local previz project')) }
  })
}

/** Native IndexedDB CAS; two windows cannot silently overwrite one another. */
export async function saveThreePrevizLocal(key: string, scene: DirectorSceneData, expectedRevision: number, preparedScene?: Record<string, unknown>, canvasBase?: string): Promise<ThreePrevizLocalRecord> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('scenes', 'readwrite')
    const store = transaction.objectStore('scenes')
    const request = store.get(key)
    let result: ThreePrevizLocalRecord
    let error: Error | undefined
    request.onsuccess = () => {
      const previous = request.result as ThreePrevizLocalRecord | undefined
      if ((previous?.revision ?? 0) !== expectedRevision) { error = new ThreePrevizLocalConflict(); transaction.abort(); return }
      result = { key, revision: expectedRevision + 1, scene: structuredClone(scene), savedAt: new Date().toISOString(), ...(preparedScene ? { preparedScene } : {}), ...(canvasBase ? { canvasBase } : {}) }
      store.put({ ...result, ...packThreePrevizAssets(scene) })
    }
    transaction.oncomplete = () => { db.close(); resolve(result) }
    transaction.onerror = transaction.onabort = () => { db.close(); reject(error ?? new Error('Local previz save failed; export to keep edits')) }
  })
}


/** Remove only the recovery copy that this save confirmed, never a newer copy. */
export async function deleteThreePrevizLocal(key: string, revision: number, savedAt: string): Promise<void> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('scenes', 'readwrite')
    const store = transaction.objectStore('scenes')
    const request = store.get(key)
    request.onsuccess = () => {
      const current = request.result as ThreePrevizLocalRecord | undefined
      if (current?.revision === revision && current.savedAt === savedAt) store.delete(key)
    }
    transaction.oncomplete = () => { db.close(); resolve() }
    transaction.onerror = transaction.onabort = () => { db.close(); reject(new Error('Failed to clean recovery copy')) }
  })
}
