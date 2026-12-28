export type GuestPermissionState = 'requesting' | 'denied' | 'granted' | 'unsupported'
export type GuestSocketState = 'idle' | 'joining' | 'connecting' | 'waiting' | 'connected' | 'error' | 'reset'
export type GuestSceneState = 'loading' | 'ready' | 'error'
export type GuestViewKind = 'need-camera' | 'need-safari' | 'connecting' | 'loading' | 'load-error' | 'disconnected' | 'reset' | 'ready'

export function guestViewStatus({
  permission,
  ws,
  snapshot,
  scene,
}: {
  permission: GuestPermissionState
  ws: GuestSocketState
  snapshot: boolean
  scene: GuestSceneState
}): { kind: GuestViewKind; message: string } {
  if (permission === 'unsupported') return { kind: 'need-safari', message: 'This scan window lacks live view; scan again with the phone browser' }
  if (permission === 'denied') return { kind: 'need-camera', message: 'Phone camera moves require HTTPS' }
  if (permission === 'requesting') return { kind: 'connecting', message: 'Checking secure connection' }
  if (ws === 'reset') return { kind: 'reset', message: 'Computer reset; scan again' }
  if (ws === 'error') return { kind: 'disconnected', message: 'Connection lost, keep the network' }
  if (ws === 'joining') return { kind: 'connecting', message: 'Verifying pairing' }
  if (ws === 'waiting') return { kind: 'connecting', message: 'Signaling connected, setting up LAN video' }
  if (ws !== 'connected') return { kind: 'connecting', message: 'Connecting virtual camera signaling' }
  if (!snapshot) return { kind: 'connecting', message: 'Syncing computer camera' }
  if (scene === 'error') return { kind: 'load-error', message: 'No camera view received; tap to retry' }
  if (scene !== 'ready') return { kind: 'loading', message: 'Receiving camera view' }
  return { kind: 'ready', message: '' }
}
