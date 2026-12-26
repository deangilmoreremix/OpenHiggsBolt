/**
 * Everything the user has made or uploaded that can go on a Video Page, newest first, in one list.
 *
 * Two stores hold it and neither one has all of it:
 *  - the asset library (`/api/assets/library`): uploads, and results of studios that call MuAPI through
 *    packages/studio/src/muapi.js;
 *  - the account's generations (`/api/generations`, the "Library" tab): the finished result every studio reports
 *    through the shell's onGenerationComplete (VFX, Thumbnail, Design Agent, Zack D, GO AI, Edit, ...).
 * A result that only reached the second one used to be missing from the Video Pages picker, so both are read here.
 * Each read is best effort: a failed one leaves the other's items.
 */

export type LibraryMedia = {
  id: string
  url: string
  kind: 'video' | 'image'
  name: string
  thumbnail_url?: string | null
  studio?: string
  created_at: string
  /** The provider link an account copy was made from (the asset library keeps that one). */
  sourceUrl?: string
}

type Kind = 'video' | 'image'

const when = (a: { created_at?: unknown; createdAt?: unknown; timestamp?: unknown }) => {
  const raw = a.created_at ?? a.createdAt ?? a.timestamp
  const ms = typeof raw === 'number' ? raw : Date.parse(String(raw ?? ''))
  return Number.isFinite(ms) ? ms : 0
}

export async function listLibraryMedia({ kinds = ['video', 'image'], limit = 60 }: { kinds?: Kind[]; limit?: number } = {}): Promise<LibraryMedia[]> {
  const fromAssets = import('studio/src/lib/assetStore.js')
    .then(async (m) => {
      const list = m.listAssets as (o: { kind?: string; limit?: number }) => Promise<any[]>
      const groups = await Promise.all(kinds.map((kind) => list({ kind, limit }).catch(() => []).then((rows) => (rows || []).map((a) => ({ a, kind })))))
      return groups.flat().map(({ a, kind }): LibraryMedia => ({
        id: String(a?.id ?? a?.url ?? ''), url: String(a?.url ?? ''), kind, name: String(a?.name || ''),
        thumbnail_url: a?.thumbnail_url ?? null, studio: a?.studio ?? a?.source, created_at: String(a?.created_at || a?.createdAt || ''),
      }))
    })
    .catch(() => [] as LibraryMedia[])

  const fromAccount = import('@/src/lib/accountGenerations.js')
    .then(async (m) => {
      const rows = await (m.listAccountGenerations as () => Promise<any[]>)()
      return (rows || [])
        .filter((a) => (a?.type === 'video' || a?.type === 'image') && kinds.includes(a.type))
        .map((a): LibraryMedia => ({
          id: String(a.id ?? a.url ?? ''), url: String(a.url ?? ''), kind: a.type, name: String(a.prompt || '').slice(0, 80),
          thumbnail_url: a.thumbnail_url ?? null, studio: a.studio, created_at: String(a.created_at ?? a.timestamp ?? ''),
          // Only a copy the server confirmed it made (`stored`) may stand in for the provider link it names.
          sourceUrl: a.parameters?.stored === true && typeof a.parameters?.source_url === 'string' ? a.parameters.source_url : undefined,
        }))
    })
    .catch(() => [] as LibraryMedia[])

  const [assets, account] = await Promise.all([fromAssets, fromAccount])
  // An account copy is stored under a durable address and remembers the provider link it came from (the asset library
  // keeps the provider link, which can expire). Keep the durable address and the asset's file name for such a pair.
  const durableFor = new Map<string, LibraryMedia>()
  for (const item of account) if (item.sourceUrl) durableFor.set(`${item.kind}:${item.sourceUrl}`, item)
  const seen = new Set<string>()
  const merged: LibraryMedia[] = []
  const add = (item: LibraryMedia) => {
    if (!item.url || seen.has(item.url)) return
    seen.add(item.url)
    merged.push(item)
  }
  for (const item of assets) {
    const durable = durableFor.get(`${item.kind}:${item.url}`)
    add(durable ? { ...durable, name: item.name || durable.name, created_at: item.created_at || durable.created_at } : item)
  }
  for (const item of account) if (!(item.sourceUrl && seen.has(item.sourceUrl))) add(item)
  return merged.sort((a, b) => when(b) - when(a)).slice(0, limit * kinds.length)
}
