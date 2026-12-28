'use client'

import { Button, InputNumber, Select, Slider } from 'antd'
import { RotateLeftOutlined } from '@ant-design/icons'
import type {
  DirectorCamera,
  DirectorCameraBodyId,
  DirectorLensSeriesId,
  DirectorLensSpec,
  DirectorObject,
  DirectorSensorFormat,
} from '@/types/studio'
import {
  changeDirectorCameraBody,
  changeDirectorLensSeries,
  changeDirectorSensorFormat,
  DIRECTOR_CAMERA_BODIES,
  DIRECTOR_LENS_SERIES,
  DIRECTOR_SENSOR_FORMATS,
  findDirectorCameraBody,
  findDirectorLensSeries,
  normalizeDirectorLensSpec,
} from '@/utils/studio/directorCameraCatalog'
import {
  resolveDirectorAimTarget,
  resolveDirectorCameraOrientation,
  updateDirectorCameraOrientation,
} from '@/utils/studio/directorCameraPose'
import { directorLensFov } from '@/utils/studio/directorLens'
import { useDirectorCameraPreviewStore } from './directorCameraPreviewStore'

export interface DirectorCameraConfigurationValue {
  camera: DirectorCamera
  lens: DirectorLensSpec
  aimObjectId?: string
}

const CAMERA_MOTION_HINT = 'Dragging the monitor only rotates the view; camera XYZ stays fixed. Scroll changes FOV and focal length.'

export function DirectorCameraConfiguration({
  value,
  objects,
  aspect,
  disabled = false,
  showTitle = true,
  motionPreview,
  onChange,
}: {
  value: DirectorCameraConfigurationValue
  objects: DirectorObject[]
  aspect: number
  disabled?: boolean
  /** 外层属性面板已有主标题时不再重复显示。 */
  showTitle?: boolean
  motionPreview?: { sceneId: string; cameraId: string }
  onChange: (value: DirectorCameraConfigurationValue) => void
}) {
  const lens = normalizeDirectorLensSpec(value.lens)
  const body = findDirectorCameraBody(lens.cameraBody)
  const series = findDirectorLensSeries(lens.lensSeries)
  const orientation = resolveDirectorCameraOrientation(value.camera)
  const sensorOptions = DIRECTOR_SENSOR_FORMATS
    .filter((item) => body.sensorFormats.includes(item.id))
    .map((item) => ({ value: item.id, label: `${item.label} · ${item.sensorWidthMm}mm` }))
  const focalLengths = series.focalLengths.includes(lens.focalLengthMm)
    ? series.focalLengths
    : [lens.focalLengthMm, ...series.focalLengths]

  const commitLens = (nextLens: DirectorLensSpec) => {
    const normalized = normalizeDirectorLensSpec(nextLens)
    onChange({
      ...value,
      lens: normalized,
      camera: { ...value.camera, fov: directorLensFov(normalized, aspect) },
    })
  }
  const patchPosition = (index: number, next: number | null) => {
    if (next === null) return
    const position = [...value.camera.position] as DirectorCamera['position']
    position[index] = next
    onChange({ ...value, aimObjectId: undefined, camera: { ...value.camera, position } })
  }
  const patchOrientation = (key: 'yaw' | 'pitch' | 'roll', next: number | null) => {
    if (next === null) return
    onChange({
      ...value,
      aimObjectId: undefined,
      camera: updateDirectorCameraOrientation(value.camera, { [key]: next }),
    })
  }
  const selectAim = (id?: string) => {
    const object = objects.find((item) => item.id === id)
    onChange({
      ...value,
      aimObjectId: object?.id,
      camera: object ? { ...value.camera, target: resolveDirectorAimTarget(object) } : value.camera,
    })
  }

  return (
    <div className={`director-camera-config${disabled ? ' is-locked' : ''}`}>
      <section className="director-control-section director-control-section--flat" aria-label="Camera properties">
        <div className="director-section-title">
          <div className="director-camera-config__heading">
            {showTitle ? <strong>Camera properties</strong> : null}
            <span>Camera system and optics</span>
          </div>
          <em className="director-camera-config__fov">FOV {value.camera.fov.toFixed(1)}°</em>
        </div>

        <div className="director-camera-config__grid" role="group" aria-label="Optics">
          <label className="director-camera-config__cell">
            <span>Camera</span>
            <Select
              aria-label="Camera"
              size="small"
              disabled={disabled}
              value={lens.cameraBody ?? 'digital-cinema'}
              options={DIRECTOR_CAMERA_BODIES.map((item) => ({ value: item.id, label: item.label }))}
              onChange={(id) => commitLens(changeDirectorCameraBody(lens, id as DirectorCameraBodyId))}
            />
          </label>
          <label className="director-camera-config__cell">
            <span>Lens series</span>
            <Select
              aria-label="Lens series"
              size="small"
              disabled={disabled}
              value={lens.lensSeries ?? 'cine-prime'}
              options={DIRECTOR_LENS_SERIES.map((item) => ({ value: item.id, label: item.label }))}
              onChange={(id) => commitLens(changeDirectorLensSeries(lens, id as DirectorLensSeriesId))}
            />
          </label>
          <label className="director-camera-config__cell">
            <span>Focal length</span>
            <Select
              aria-label="Focal length"
              size="small"
              disabled={disabled}
              value={lens.focalLengthMm}
              options={focalLengths.map((item, index) => ({
                value: item,
                label: `${item}mm${index === 0 && !series.focalLengths.includes(item) ? ' · current view' : ''}`,
              }))}
              onChange={(focalLengthMm) => commitLens({ ...lens, focalLengthMm: Number(focalLengthMm) })}
            />
          </label>
          <label className="director-camera-config__cell">
            <span>Aperture</span>
            <Select
              aria-label="Aperture"
              size="small"
              disabled={disabled}
              value={lens.apertureF ?? series.defaultAperture}
              options={series.apertures.map((item) => ({ value: item, label: `f/${item}` }))}
              onChange={(apertureF) => commitLens({ ...lens, apertureF: Number(apertureF) })}
            />
          </label>
        </div>

        <label className="director-field">
          <span>Frame format</span>
          <Select
            aria-label="Frame format"
            size="small"
            disabled={disabled}
            value={lens.bodyName}
            options={sensorOptions}
            onChange={(id) => commitLens(changeDirectorSensorFormat(lens, id as DirectorSensorFormat))}
          />
        </label>

        <dl className="director-camera-config__specs">
          <div>
            <dt>Max quality</dt>
            <dd>{body.maxResolution}</dd>
          </div>
          <div>
            <dt>Frame rate</dt>
            <dd>{body.frameRate}</dd>
          </div>
          <div>
            <dt>Native ISO</dt>
            <dd>{body.nativeIso}</dd>
          </div>
          <div>
            <dt>Lens mount</dt>
            <dd>{body.mount}</dd>
          </div>
          <p>{body.summary} · {series.summary}</p>
        </dl>
      </section>

      <section className="director-control-section director-control-section--flat" aria-label="Position and orientation">
        <div className="director-section-title">
          <div className="director-camera-config__heading">
            <strong>Position and orientation</strong>
            <span>Body position and view direction are independent</span>
          </div>
          <span className="director-camera-config__unit">Units: m / °</span>
        </div>

        <div className="director-vector-control" aria-label="Camera coordinates">
          <span>Camera coordinates</span>
          {(['X', 'Y', 'Z'] as const).map((axis, index) => (
            <label key={axis}>
              {axis}
              <InputNumber
                size="small"
                step={0.1}
                precision={2}
                aria-label={`Position ${axis}`}
                value={value.camera.position[index]}
                disabled={disabled}
                onChange={(next) => patchPosition(index, next)}
              />
            </label>
          ))}
        </div>

        <OrientationControl label="Yaw" value={orientation.yaw} min={-180} max={180} disabled={disabled} onChange={(next) => patchOrientation('yaw', next)} />
        <OrientationControl label="Pitch" value={orientation.pitch} min={-89} max={89} disabled={disabled} onChange={(next) => patchOrientation('pitch', next)} />
        <OrientationControl label="Roll" value={orientation.roll} min={-180} max={180} disabled={disabled} onChange={(next) => patchOrientation('roll', next)} />

        <label className="director-field">
          <span>Look at object</span>
          <Select
            aria-label="Look at"
            size="small"
            allowClear
            placeholder="Choose object"
            disabled={disabled}
            value={value.aimObjectId}
            options={objects.map((item) => ({ value: item.id, label: item.name }))}
            onChange={selectAim}
          />
        </label>

        <p className="director-field__hint">
          {motionPreview ? <CameraMotionHint {...motionPreview} /> : CAMERA_MOTION_HINT}
        </p>
      </section>
    </div>
  )
}

function CameraMotionHint({ sceneId, cameraId }: { sceneId: string; cameraId: string }) {
  const hint = useDirectorCameraPreviewStore((state) => {
    if (state.sceneId !== sceneId || state.cameraId !== cameraId || !state.camera) return CAMERA_MOTION_HINT
    const { yaw, pitch } = resolveDirectorCameraOrientation(state.camera)
    return `Live view · yaw ${yaw.toFixed(0)}° · pitch ${pitch.toFixed(0)}° · FOV ${state.camera.fov.toFixed(1)}°`
  })
  return hint
}

function OrientationControl({
  label,
  value,
  min,
  max,
  disabled,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  disabled: boolean
  onChange: (value: number | null) => void
}) {
  return (
    <div className="director-camera-config__orient">
      <span>{label}</span>
      <Button
        type="text"
        size="small"
        aria-label={`Reset ${label}`}
        icon={<RotateLeftOutlined />}
        disabled={disabled || value === 0}
        onClick={() => onChange(0)}
      />
      <Slider
        className="director-camera-config__slider"
        min={min}
        max={max}
        step={0.1}
        value={value}
        disabled={disabled}
        onChange={onChange}
      />
      <InputNumber
        size="small"
        min={min}
        max={max}
        step={0.1}
        precision={1}
        value={value}
        disabled={disabled}
        onChange={onChange}
      />
    </div>
  )
}
