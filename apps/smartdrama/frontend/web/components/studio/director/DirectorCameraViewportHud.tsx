'use client'

import { useState } from 'react'
import { DownOutlined, UpOutlined } from '@ant-design/icons'
import type { DirectorSceneData } from '@/types/studio'
import {
  findDirectorCameraBody,
  findDirectorLensSeries,
  findDirectorSensorFormat,
} from '@/utils/studio/directorCameraCatalog'
import { resolveDirectorCameraLens } from './directorCameraState'
import { useDirectorCameraPreviewStore } from './directorCameraPreviewStore'

export function DirectorCameraViewportHud({
  scene,
  cameraId,
}: {
  scene: DirectorSceneData
  cameraId: string
}) {
  const [collapsed, setCollapsed] = useState(true)
  const previewCamera = useDirectorCameraPreviewStore((state) => (
    state.sceneId === scene.id && state.cameraId === cameraId ? state.camera : null
  ))
  const previewLens = useDirectorCameraPreviewStore((state) => (
    state.sceneId === scene.id && state.cameraId === cameraId ? state.lens : null
  ))
  const lens = previewLens ?? resolveDirectorCameraLens(scene, cameraId)
  const camera = previewCamera ?? (cameraId === 'main-camera'
    ? scene.camera
    : scene.cameraBookmarks?.find((item) => item.id === cameraId)?.camera)
  if (!camera) return null

  const body = findDirectorCameraBody(lens.cameraBody)
  const series = findDirectorLensSeries(lens.lensSeries)
  const sensor = findDirectorSensorFormat(lens.bodyName)
  const name = cameraId === 'main-camera'
    ? 'Main camera'
    : scene.cameraBookmarks?.find((item) => item.id === cameraId)?.name ?? 'Camera'
  const aperture = lens.apertureF ?? series.defaultAperture

  return (
    <aside
      className={`director-camera-hud${collapsed ? ' is-collapsed' : ''}`}
      aria-label={`${name} camera parameters`}
    >
      <header className="director-camera-hud__head">
        <div className="director-camera-hud__title">
          <strong>Selected camera</strong>
          {!collapsed ? <span>{name}</span> : null}
        </div>
        {!collapsed ? (
          <em className="director-camera-hud__fov">FOV {camera.fov.toFixed(1)}°</em>
        ) : null}
        <button
          type="button"
          className="director-monitor__toggle"
          aria-label={collapsed ? 'Expand camera parameters' : 'Collapse camera parameters'}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((value) => !value)}
        >
          {collapsed ? <DownOutlined /> : <UpOutlined />}
        </button>
      </header>

      <div className="director-camera-hud__body" hidden={collapsed}>
        <dl className="director-camera-hud__specs">
          <div>
            <dt>Body</dt>
            <dd>{body.label}</dd>
          </div>
          <div>
            <dt>Shot</dt>
            <dd>{series.label}</dd>
          </div>
          <div>
            <dt>Focal length</dt>
            <dd>{lens.focalLengthMm.toFixed(0)}mm</dd>
          </div>
          <div>
            <dt>Aperture</dt>
            <dd>f/{aperture}</dd>
          </div>
        </dl>

        <p className="director-camera-hud__hint">
          {sensor.label} · body stays put while you drag the monitor
        </p>
      </div>
    </aside>
  )
}
