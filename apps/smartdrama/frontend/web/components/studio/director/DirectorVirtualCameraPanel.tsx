'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { CameraOutlined, CaretRightOutlined, QuestionCircleOutlined, ReloadOutlined } from '@ant-design/icons'
import { App, Alert, Button, Image, InputNumber, Select, Space } from 'antd'
import QRCode from 'qrcode'
import type { DirectorSceneData } from '@/types/studio'
import { useDirectorPlaybackStore } from './directorPlaybackStore'
import { isDirectorCameraLocked } from './directorCameraState'
import { DirectorPathTransformFields } from './DirectorPathTransformFields'
import {
  addDirectorPresetToScene,
  startDirectorCameraPathDrawing,
  updateDirectorCameraClip,
  type DirectorPathDrawMode
} from './directorMotionPanelState'
import type { DirectorCameraMovePreset } from '@/utils/studio/directorPathPresets'
import type { DirectorViewportHandle } from './DirectorViewport'
import { DirectorPrevizRenderer } from './directorPrevizRenderer'
import { resolveDirectorCamera } from './directorCameraState'
import type { DirectorCameraVideoSource } from '@/utils/studio/directorRtcSession'
import { createDirectorPreviewFrameClock } from '@/utils/studio/directorPreviewFrameClock'
import { useVirtualCameraHost } from '@/hooks/studio/useVirtualCameraHost'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'

const PRESETS: Array<{ value: DirectorCameraMovePreset; label: string }> = [
  { value: 'orbit', label: 'Orbit' },
  { value: 'half-orbit', label: 'Half arc' },
  { value: 'dolly-in', label: 'Push in' },
  { value: 'dolly-out', label: 'Pull out' },
  { value: 'crane', label: 'Crane' },
  { value: 'truck', label: 'Truck' },
  { value: 'spiral', label: 'Spiral up' }
]

const DRAW_MODES: Array<{ value: DirectorPathDrawMode; label: string }> = [
  { value: 'stroke', label: 'Pencil' },
  { value: 'circle', label: 'Circle' },
  { value: 'line', label: 'Line' },
  { value: 'rect', label: 'Rectangle' },
  { value: 'pen', label: 'Pen' }
]

export function DirectorVirtualCameraPanel({
  scene,
  cameraId,
  onChange,
  onPreviewChange,
  getLiveScene,
  onSelect,
  beforePair,
  workspaceId,
  viewport
}: {
  scene: DirectorSceneData
  cameraId: string
  onChange: (scene: DirectorSceneData) => void
  onPreviewChange: (scene: DirectorSceneData, cameraId: string) => void
  getLiveScene?: () => DirectorSceneData
  onSelect: (cameraId: string) => void
  beforePair?: () => Promise<void>
  workspaceId: string
  viewport?: React.RefObject<DirectorViewportHandle | null>
}) {
  const { message } = App.useApp()
  const [video, setVideo] = useState<DirectorCameraVideoSource | null>(null)
  const [previewError, setPreviewError] = useState('')
  const latest = useRef({ scene, cameraId, getLiveScene })
  useEffect(() => {
    if (!viewport) return
    let renderer: DirectorPrevizRenderer
    try {
      renderer = new DirectorPrevizRenderer()
      renderer.resize(960, 540)
      setPreviewError('')
    } catch {
      setPreviewError('This device can\'t start the phone viewfinder')
      return
    }
    const listeners = new Set<() => void>()
    let frame = 0
    const frameDue = createDirectorPreviewFrameClock()
    const tick = (now: number) => {
      frame = 0
      if (!listeners.size) return
      if (!document.hidden && frameDue(now)) {
        const runtime = viewport.current?.getRuntime()
        const current = latest.current
        const scene = current.getLiveScene?.() ?? current.scene
        const camera = resolveDirectorCamera(scene, current.cameraId)
        if (runtime && camera) {
          renderer.syncInteractiveCamera(current.cameraId, camera)
          renderer.drawInteractive(runtime, scene, useDirectorPlaybackStore.getState().playhead, false)
          listeners.forEach(listener => listener())
        }
      }
      frame = requestAnimationFrame(tick)
    }
    setVideo({
      canvas: renderer.previewCanvas,
      subscribeFrames: listener => {
        listeners.add(listener)
        if (!frame) frame = requestAnimationFrame(tick)
        return () => {
          listeners.delete(listener)
          if (!listeners.size) {
            cancelAnimationFrame(frame)
            frame = 0
          }
        }
      },
    })
    return () => {
      cancelAnimationFrame(frame)
      listeners.clear()
      renderer.dispose()
    }
  }, [viewport])
  const [duration, setDuration] = useState(3)
  const [selectedClipId, setSelectedClipId] = useState<string>()
  const [qrImage, setQrImage] = useState<{ url: string; data: string }>()
  const [expiredPairingDeadline, setExpiredPairingDeadline] = useState<number>()
  const locked = isDirectorCameraLocked(scene, cameraId)
  const host = useVirtualCameraHost({
    workspaceId,
    video,
    scene,
    cameraId,
    beforePair,
    getLiveScene,
    onPreviewChange,
    onCommitChange: onChange,
    onCameraRejected: onSelect,
    onError: (text) => message.warning(text)
  })
  const boundCameraId = host.session?.cameraId ?? cameraId
  useEffect(() => {
    latest.current = { scene, cameraId: boundCameraId, getLiveScene }
  }, [scene, boundCameraId, getLiveScene])
  const clips = useMemo(
    () =>
      (scene.timeline?.pathClips ?? []).filter(
        (clip) => clip.targetKind === 'camera' && clip.targetId === cameraId
      ),
    [cameraId, scene.timeline?.pathClips]
  )
  const pairingDeadline = host.connection === 'waiting' ? host.session?.pairingExpiresAtMs : undefined
  const pairingExpired = pairingDeadline !== undefined && pairingDeadline === expiredPairingDeadline
  useEffect(() => {
    if (pairingDeadline === undefined) return
    const timer = window.setTimeout(() => setExpiredPairingDeadline(pairingDeadline), Math.max(0, pairingDeadline - Date.now()))
    return () => window.clearTimeout(timer)
  }, [pairingDeadline])
  const selectedClip = clips.find((clip) => clip.id === selectedClipId)

  useEffect(() => {
    if (selectedClipId && clips.some((clip) => clip.id === selectedClipId)) return
    setSelectedClipId(clips.at(-1)?.id)
  }, [clips, selectedClipId])

  useEffect(() => {
    let disposed = false
    if (!host.qrUrl || host.connection !== 'waiting') return
    const url = host.qrUrl
    void QRCode.toDataURL(url, { width: 196, margin: 1, color: { dark: '#111820', light: '#ffffff' } })
      .then((value) => {
        if (!disposed) setQrImage({ url, data: value })
      })
      .catch(() => {
        if (!disposed) setQrImage(undefined)
      })
    return () => {
      disposed = true
    }
  }, [host.connection, host.qrUrl])

  const runPreset = (value: string) => {
    const [mode, preset] = value.split(':') as ['replace' | 'append', DirectorCameraMovePreset]
    try {
      const next = addDirectorPresetToScene(
        scene,
        cameraId,
        preset,
        mode,
        duration,
        useDirectorPlaybackStore.getState().playhead
      )
      onChange(next)
      setSelectedClipId(next.timeline?.pathClips?.filter((clip) => clip.targetId === cameraId).at(-1)?.id)
    } catch (error) {
      message.warning((error as Error).message)
    }
  }

  const recordLabel = host.recording ? 'Stop and save'
    : host.recordingStatus === 'error' && host.recordingTake ? 'Retry save' : 'Record camera move'
  const recordDisabled = host.connection !== 'connected' || locked || host.recordingBusy || (!host.recording && !!host.recordingStartBlockedReason)
  const recordHint = host.recordingBusy ? 'Processing recording, please wait'
    : host.recording ? 'Stop recording and save to timeline'
      : locked ? 'Unlock the camera first' : host.recordingStartBlockedReason || 'Record phone camera moves to this canvas timeline'
  const pairLabel = host.connection === 'error' ? 'Retry connection'
    : host.session?.guestOnline ? 'Pair again' : 'Refresh QR code'
  const pairBlockedReason = previewError || (host.recording || host.recordingBusy ? 'Finish the current recording first'
    : host.connection === 'creating' ? 'Creating pairing session' : '')
  const pairHint = pairBlockedReason || (host.session?.guestOnline ? 'Disconnect this phone and create a new QR code' : 'Create a new phone pairing QR code')
  const recordStatus = host.recordingStatus === 'starting' ? 'Confirming recording start…'
    : host.recordingStatus === 'saving' ? 'Saving and syncing timeline…'
      : host.recordingTake && host.recordingStatus === 'recording'
        ? `Recording · ${host.recordingTake.frameCount} frames saved` : ''
  const savedTakes = host.recordingDrafts.filter(take => take.state !== 'DISCARDED')

  return (
    <div className="director-inspector__scroll director-motion-panel">
      <section
        className="director-control-section director-control-section--flat director-virtual-camera"
        aria-label="Virtual camera"
      >
        <div className="director-section-title">
          <span className="director-virtual-camera__heading">
            <strong>Virtual camera</strong>
            <StudioCanvasTooltip title="Connect phone and computer to the same Wi-Fi and scan. Keep this panel open while pairing and moving.">
              <button type="button" className="director-virtual-camera__help" aria-label="Virtual camera connection guide"><QuestionCircleOutlined /></button>
            </StudioCanvasTooltip>
          </span>
          <span
            className={`director-virtual-camera__status${host.connection === 'connected' ? ' is-connected' : ''}`}
          >
            <i />
            {previewError ? 'Viewfinder unavailable' : host.connection === 'connected'
              ? 'Connected'
              : host.connection === 'creating'
                ? 'Creating session'
                : host.connection === 'error' ? 'Connection failed' : 'Waiting for connection'}
          </span>
        </div>
        {host.connection === 'connected' ? (
          <div role="status" className="director-virtual-camera__connected">Phone connected · live camera preview</div>
        ) : host.connection === 'waiting' && !host.session?.guestOnline && !pairingExpired && host.qrUrl && qrImage?.url === host.qrUrl ? (
          <div className="director-virtual-camera__qr">
            <Image preview={false} src={qrImage.data} alt="Phone virtual camera QR code" />
          </div>
        ) : (
          <div role="status" className="director-virtual-camera__connected">
            {previewError || (host.connection === 'error' ? host.connectionError || 'Signaling session unavailable'
              : host.connection === 'creating' ? 'Creating signaling session…'
                : host.session?.guestOnline ? 'Phone scanned, connecting over LAN…'
                  : pairingExpired ? 'QR code expired, refresh'
                    : !host.session?.pairingCode ? 'Create a new QR code'
                      : !host.qrUrl ? 'No HTTPS entry reachable by the phone in this environment' : 'Preparing QR code…')}
          </div>
        )}
        <div className="director-virtual-camera__actions">
          <StudioCanvasTooltip title={recordHint}>
            <span tabIndex={recordDisabled ? 0 : undefined}>
              <Button size="small" icon={<CameraOutlined />} danger={host.recording} loading={host.recordingBusy}
                disabled={recordDisabled}
                onClick={host.toggleRecording}>{recordLabel}</Button>
            </span>
          </StudioCanvasTooltip>
          <StudioCanvasTooltip title={pairHint}>
            <span tabIndex={pairBlockedReason ? 0 : undefined}>
              <Button size="small" icon={<ReloadOutlined />} loading={host.refreshing}
                disabled={!!pairBlockedReason}
                onClick={host.refreshQr}>{pairLabel}</Button>
            </span>
          </StudioCanvasTooltip>
        </div>
        {recordStatus && <div role="status" className="director-virtual-camera__record-status">{recordStatus}</div>}
        {host.recordingError && <Alert type="warning" showIcon message={host.recordingError} />}
        <details className="director-virtual-camera__history">
          <summary><CaretRightOutlined aria-hidden />Recording and recovery{savedTakes.length > 0 && <span>{savedTakes.length}</span>}</summary>
          <div className="director-virtual-camera__history-tools">
            <StudioCanvasTooltip title="Server-saved segments can be restored after a disconnect. Reconnect the original camera first; restored content is inserted at the playhead.">
              <button type="button" className="director-virtual-camera__help" aria-label="Recording recovery guide"><QuestionCircleOutlined /></button>
            </StudioCanvasTooltip>
            <Button size="small" type="text" loading={host.recordingsLoading} disabled={host.recordingBusy}
              onClick={() => void host.refreshRecordings()}>Refresh recordings</Button>
          </div>
          {savedTakes.map(take => <div key={take.takeId} className="director-virtual-camera__take">
            <div>{(take.durationMs / 1000).toFixed(1)} s · {take.frameCount} frames · {take.state === 'APPLIED' ? 'Applied' : take.state === 'READY' ? 'Saved, to apply' : 'To recover'}{take.recovered ? ' (saved prefix)' : ''}</div>
            <Space wrap>
              <StudioCanvasTooltip title={take.state !== 'APPLIED' && host.connection !== 'connected' ? 'Reconnect the original camera first' : undefined}>
                <span><Button size="small" disabled={host.recordingBusy || host.recording || (take.state !== 'APPLIED' && host.connection !== 'connected')}
                  onClick={() => host.recoverRecording(take)}>{take.state === 'APPLIED' ? 'Sync recording' : 'Restore segment'}</Button></span>
              </StudioCanvasTooltip>
              {take.state !== 'APPLIED' && <Button danger size="small" disabled={host.recordingBusy || host.recording} onClick={() => host.discardRecording(take)}>Discard draft</Button>}
            </Space>
          </div>)}
          {!savedTakes.length && !host.recordingsLoading && <p className="director-virtual-camera__record-status">No saved recordings</p>}
          {host.recordingCursor && <Button size="small" loading={host.recordingsLoading} onClick={() => void host.refreshRecordings(host.recordingCursor!)}>More recordings</Button>}
        </details>
      </section>

      <section
        className={`director-control-section director-control-section--flat${locked ? ' is-locked' : ''}`}
        aria-label="Preset moves"
      >
        <div className="director-section-title">
          <strong>Preset moves</strong>
        </div>
        <label className="director-field">
          <span>Duration</span>
          <Space.Compact>
            <InputNumber
              size="small"
              min={0.2}
              step={0.1}
              value={duration}
              disabled={locked}
              onChange={(value) => value !== null && setDuration(Math.max(0.2, value))}
            />
            <span className="director-field-unit"> s</span>
          </Space.Compact>
        </label>
        <Select<string>
          aria-label="Choose preset move"
          placeholder="Replace or append move"
          disabled={locked}
          value={null}
          onChange={runPreset}
          options={[
            {
              label: 'Replace move',
              options: PRESETS.map((item) => ({ value: `replace:${item.value}`, label: item.label }))
            },
            {
              label: 'Append move',
              options: PRESETS.map((item) => ({ value: `append:${item.value}`, label: item.label }))
            }
          ]}
        />
      </section>

      <section
        className={`director-control-section director-control-section--flat${locked ? ' is-locked' : ''}`}
        aria-label="Create motion path"
      >
        <div className="director-section-title">
          <strong>Create motion path</strong>
        </div>
        <Select<DirectorPathDrawMode>
          aria-label="Choose path tool"
          placeholder="Pencil / Circle / Line / Rectangle / Pen"
          disabled={locked}
          value={null}
          options={DRAW_MODES}
          onChange={(mode) => {
            try {
              onChange(startDirectorCameraPathDrawing(scene, cameraId, mode))
            } catch (error) {
              message.warning((error as Error).message)
            }
          }}
        />
      </section>

      <section className="director-control-section director-control-section--flat" aria-label="Choose path clip">
        <div className="director-section-title">
          <strong>Current clip</strong>
        </div>
        <Select
          aria-label="Choose path clip"
          placeholder="No path on this camera"
          value={selectedClipId}
          options={clips.map((clip, index) => ({
            value: clip.id,
            label: `${index + 1}. ${clip.preset ? PRESETS.find((item) => item.value === clip.preset)?.label : 'Custom path'} · ${clip.start.toFixed(1)}–${clip.end.toFixed(1)}s`
          }))}
          onChange={setSelectedClipId}
        />
      </section>

      <DirectorPathTransformFields
        clip={selectedClip}
        disabled={locked}
        onChange={(clip) => {
          try {
            onChange(updateDirectorCameraClip(scene, clip))
          } catch (error) {
            message.warning((error as Error).message)
          }
        }}
      />
    </div>
  )
}
