import { TOKEN_KEY } from '@/config/embed'
import { createRandomUuid } from '@/utils/clientId'
import { maybeDecryptApiPayload } from '@/utils/apiCrypto'
import { canvasApiBaseUrl, prepareCanvasApiPayload, resolveCanvasApiUrl } from '@/utils/canvas/canvasApiClient'
import { parseCanvasApiJson } from '@/utils/canvas/parseCanvasApiJson'
import type { DirectorSceneData } from '@/types/studio'

export interface DirectorScope {
  projectId: string
  workspaceId?: string
}
export interface DirectorCameraRoom {
  sessionId: string
  roomEpoch: string
  state: string
  stateVersion: number
  peerEpoch: number
  bindingEpoch: number
  cameraId: string
  hostOnline: boolean
  guestOnline: boolean
  expiresAtMs: number
  serverTimeMs: number
  networkPolicy: 'LAN_DIRECT_ONLY'
  signalingPath: string
  negotiationId?: string
  negotiationUntilMs?: number
  peerBindingNonce?: string
  controlFence?: string
  pairingCode?: string
  pairingUrl?: string
  pairingExpiresAtMs?: number
  pairingRequired?: boolean
  guestGrant?: string
  wsTicket?: string
}
export interface DirectorCameraLease {
  leaseSeq: number
  expiresAtMs: number
  serverTimeMs: number
  roomEpoch: string
  peerEpoch: number
  bindingEpoch: number
  permissions: string[]
}
export class DirectorCameraError extends Error {
  constructor(
    message: string,
    readonly code?: string,
    readonly status?: number
  ) {
    super(message)
  }
}
const flights = new Map<string, Promise<unknown>>()
/** Isolated encrypted transport: guest never inherits the user's bearer token or login redirects. */
export function directorCameraPost<T>(path: string, body: unknown, guestGrant?: string | null, keepalive = false): Promise<T> {
  const identity = guestGrant === undefined ? localStorage.getItem(TOKEN_KEY) : guestGrant
  const key = JSON.stringify([canvasApiBaseUrl(), path, body, identity])
  const active = flights.get(key)
  if (active) return active as Promise<T>
  const promise = (async () => {
    const enc = await prepareCanvasApiPayload(body),
      headers = { ...enc.headers } as Record<string, string>
    if (guestGrant !== undefined) {
      if (guestGrant) headers['X-Virtual-Camera-Grant'] = guestGrant
    } else {
      const token = localStorage.getItem(TOKEN_KEY)
      if (!token) throw new DirectorCameraError('Sign in before connecting a phone', 'AUTH_REQUIRED', 401)
      if (token !== identity) throw new DirectorCameraError('Sign-in changed, retry', 'AUTH_CHANGED', 401)
      headers.Authorization = `Bearer ${token}`
    }
    const abort = new AbortController()
    const timeout = setTimeout(() => abort.abort(), 15000)
    try {
      const response = await fetch(resolveCanvasApiUrl(`/api/user/studio/director/${path}`), {
        method: 'POST',
        headers,
        body: enc.body,
        cache: 'no-store',
        credentials: 'omit',
        keepalive,
        signal: abort.signal
      })
      const data = await maybeDecryptApiPayload<{
        code: number
        msg?: string
        data: T & { errorCode?: string }
      }>(parseCanvasApiJson(await response.text()), enc.aesKey, parseCanvasApiJson)
      if (guestGrant === undefined && localStorage.getItem(TOKEN_KEY) !== identity)
        throw new DirectorCameraError('Sign-in changed, retry', 'AUTH_CHANGED', 401)
      if (!response.ok || data.code !== 200)
        throw new DirectorCameraError(data.msg || 'Virtual camera request failed', data.data?.errorCode, response.status)
      return data.data
    } catch (error) {
      if (abort.signal.aborted) throw new DirectorCameraError('Pairing timed out, tap to retry', 'REQUEST_TIMEOUT')
      if (error instanceof SyntaxError) throw new DirectorCameraError('Pairing response error; check site gateway config', 'INVALID_RESPONSE')
      if (error instanceof TypeError) throw new DirectorCameraError('Can\'t reach pairing service; check phone network', 'NETWORK_UNAVAILABLE')
      throw error
    } finally {
      clearTimeout(timeout)
    }
  })().finally(() => flights.delete(key))
  flights.set(key, promise)
  return promise
}
export const directorCameraApi = {
  create: (scope: DirectorScope, sceneId: string, cameraId: string, requestId: string) =>
    directorCameraPost<DirectorCameraRoom>('virtual-camera/session/create', {
      ...scope,
      sceneId,
      cameraId,
      requestId,
      protocolVersion: 1
    }),
  join: (sessionId: string, pairingCode: string) =>
    directorCameraPost<DirectorCameraRoom>(
      'virtual-camera/session/join',
      { sessionId, pairingCode, protocolVersion: 1, deviceName: 'Phone browser' },
      null
    ),
  state: (sessionId: string, grant?: string) =>
    directorCameraPost<DirectorCameraRoom>('virtual-camera/session/state', { sessionId }, grant),
  ticket: (sessionId: string, grant?: string) =>
    directorCameraPost<{ wsTicket: string; signalingPath: string }>(
      'virtual-camera/session/ticket',
      { sessionId },
      grant
    ),
  negotiate: (room: DirectorCameraRoom) =>
    directorCameraPost<DirectorCameraRoom>('virtual-camera/session/negotiate', {
      sessionId: room.sessionId,
      requestId: createRandomUuid(),
      expectedPeerEpoch: room.peerEpoch
    }),
  action: (room: DirectorCameraRoom, action: string, cameraId?: string) =>
    directorCameraPost<DirectorCameraRoom>('virtual-camera/session/action', {
      sessionId: room.sessionId,
      requestId: createRandomUuid(),
      expectedRoomEpoch: room.roomEpoch,
      expectedStateVersion: room.stateVersion,
      action,
      ...(cameraId ? { cameraId } : {})
    }),
  lease: (room: DirectorCameraRoom) =>
    directorCameraPost<DirectorCameraLease>('virtual-camera/session/lease', {
      sessionId: room.sessionId,
      peerEpoch: room.peerEpoch,
      bindingEpoch: room.bindingEpoch
    }),
  close: (sessionId: string) =>
    directorCameraPost<DirectorCameraRoom>('virtual-camera/session/close', { sessionId }, undefined, true),
  detail: (scope: DirectorScope, sceneId: string) =>
    directorCameraPost<{ revision: number; scene: DirectorSceneData }>('scene/detail', { ...scope, sceneId }),
  save: (scope: DirectorScope, scene: DirectorSceneData, requestId: string) =>
    directorCameraPost<{ revision: number }>('scene/save', {
      ...scope,
      sceneId: scene.id,
      requestId,
      expectedRevision: scene.revision ?? 0,
      name: scene.name.slice(0, 100),
      scene: directorCameraScene(scene)
    })
}
/** Server camera registry is a projection; the full canvas scene remains in canvas persistence. */
export function directorCameraScene(scene: DirectorSceneData) {
  const camera = (c: DirectorSceneData['camera']) => ({
    position: c.position,
    target: c.target,
    fov: c.fov,
    roll: c.roll ?? 0
  })
  return {
    id: scene.id,
    name: scene.name,
    objects: [],
    modelAssets: [],
    lights: [],
    camera: camera(scene.camera),
    cameraBookmarks: scene.cameraBookmarks?.map((c) => ({
      id: c.id,
      camera: camera(c.camera),
      lens: c.lens,
      locked: c.locked ?? false
    })),
    mainCameraLens: scene.mainCameraLens,
    mainCameraLocked: scene.mainCameraLocked ?? false,
    activeCameraId: scene.activeCameraId,
    timeline: { duration: scene.timeline?.duration ?? 10, pathClips: (scene.timeline?.pathClips ?? []).flatMap(clip => {
      const take = clip as typeof clip & { takeId?: string }
      return take.source === 'virtual-camera' && take.takeId ? [{
        id: take.id, targetKind: take.targetKind, targetId: take.targetId, source: take.source,
        takeId: take.takeId, sessionId: take.sessionId, start: take.start, end: take.end
      }] : []
    }) },
    updatedAt: scene.updatedAt
  }
}
export function directorCameraErrorText(error: unknown) {
  const e = error as DirectorCameraError
  return (
    (
      {
        INVALID_PAIRING: 'Pairing code expired or used; refresh the QR on computer',
        INVALID_GRANT: 'Pairing expired, rescan',
        GUEST_FULL: 'A phone is already connected; pair again on computer',
        CAPACITY_REACHED: 'No connection slot; close old cameras on other devices',
        PEER_OFFLINE: 'Computer camera offline; keep the pairing panel open',
        SESSION_EXPIRED: 'Session expired, reconnect',
        SESSION_UNAVAILABLE: 'Camera session unavailable, rescan',
        NETWORK_POLICY_REJECTED: 'Put phone and computer on the same LAN',
        RTC_NEGOTIATION_FAILED: 'LAN negotiation timed out, retry',
        VIDEO_NOT_READY: 'Incomplete camera video, retry',
        CAMERA_BUSY: 'Camera in use; disconnect the old session',
        FEATURE_DISABLED: 'Phone camera not enabled on this service',
        RESOURCE_UNAVAILABLE: 'Scene assets unavailable',
        STALE_STATE: 'Session state changed, retry',
        FENCE_EXPIRED: 'Camera control lost, reconnect'
      } as Record<string, string>
    )[e?.code ?? ''] ??
    e?.message ??
    'Disconnected, retry'
  )
}
