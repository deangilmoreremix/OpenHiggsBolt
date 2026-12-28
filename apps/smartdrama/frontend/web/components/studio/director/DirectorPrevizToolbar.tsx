'use client'
import { useCallback, useRef, useState } from 'react'
import { Button, Switch, Tour } from 'antd'
import { LeftOutlined, QuestionCircleOutlined, RightOutlined, VideoCameraOutlined } from '@ant-design/icons'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'
import { useAccountOnboardingOnce } from '@/hooks/useAccountOnboardingOnce'
import type { DirectorSceneData } from '@/types/studio'

const STEPS = [
  { title: '1. Set up the scene', description: 'Add ground, blocks and other props from "Scene" on the left, or pick a model in "Model assets". With an object selected, "Object actions" at the bottom switches move, rotate and scale; edit exact values on the right.', target: 'scene' },
  { title: '2. Place characters and add actions', description: 'Click "Add character" on the left and pick a preset. With it selected, open "Action library" to add walking, running or other actions, or "Append action" on the timeline. Actions drive the body; motion paths drive position and direction.', target: 'actor' },
  { title: '3. Set camera and frame', description: 'Place a camera with "Add camera" on the left. With it selected, adjust position, target, focal length and angle on the right. "Choose aspect ratio" controls framing; the "Camera monitor" at top right shows what the camera sees.', target: 'camera' },
  { title: '4. Open the timeline and draw blocking', description: 'Click "Animation timeline" at the bottom and choose "Add track" on a character or camera row. For characters use the XZ plane and "Pencil": hold and drag in the viewport, then release. Use "New track" to add other objects.', target: 'timeline' },
  { title: '5. Adjust path, action and duration', description: 'Drag a clip\'s middle to move its start, drag the right edge for duration, click to edit parameters. "Edit range" sets the timeline range; playback and recording end at the last content. Record camera keyframes at different times.', target: 'ruler' },
  { title: '6. Play and check composition', description: 'Press play or space to preview; drag the ruler to stop on a frame. Switch "Director view / Camera view" at the top. With a storyboard, use "Preview storyboard" to check cuts.', target: 'playback' },
  { title: '7. Record the blockout video', description: 'Click "Record blockout video", choose view, resolution and name tags, then "Start recording". 30 fps, up to 120 s, free. Keep the page visible while it uploads to the canvas.', target: 'record' },
  { title: '8. Check the video on canvas', description: 'A successful recording creates a blockout video node. Click "Save" then exit, and play it on the canvas to check blocking and cuts. If upload fails, retry in the camera monitor.', target: 'save' },
  { title: '9. Prepare the AI final video', description: 'To generate the real picture, return to the same 3D previz and click "AI final video". The canvas creates a video draft referencing the blockout. Add art references, pick a model that supports reference video, check prompt and quote, then confirm.', target: 'finish' },
] as const

export function DirectorPrevizToolbar({
  scene,
  onChange,
  recording,
  openingFinish,
  tutorialReady,
  onOpenRecording,
  onOpenFinish,
  onOpenTimeline,
}: {
  scene: DirectorSceneData
  onChange: (s: DirectorSceneData) => void
  recording: boolean
  openingFinish: boolean
  tutorialReady: boolean
  onOpenRecording: () => void
  onOpenFinish: () => void
  onOpenTimeline: () => void
}) {
  const toolbar = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState(-1)
  const [moreOpen, setMoreOpen] = useState(false)
  const [manuallyOpened, setManuallyOpened] = useState(false)
  const open = useCallback(() => setStep(0), [])
  const finish = useAccountOnboardingOnce('studio-previz', tutorialReady && step < 0 && !manuallyOpened, open)
  const close = () => {
    setStep(-1)
    // Ant Tour invokes onClose immediately before onFinish on the final step.
    queueMicrotask(() => finish('skipped'))
  }
  const openTutorial = () => {
    setManuallyOpened(true)
    open()
  }

  return (
    <div ref={toolbar} className="director-toolbar" role="toolbar" aria-label="Previz tools">
      <div className="director-toolbar__primary">
        <div className="director-toolbar__cluster" role="group" aria-label="Blockout recording and final video">
          <StudioCanvasTooltip title="Set view and resolution, record and save to canvas">
            <Button size="small" type="primary" icon={<VideoCameraOutlined />} data-previz-step="record"
              disabled={recording || openingFinish} onClick={onOpenRecording}>Record blockout video</Button>
          </StudioCanvasTooltip>
          <StudioCanvasTooltip title="Prepare a final video draft from the blockout; opens recording settings if none">
            <Button size="small" data-previz-step="finish" loading={openingFinish} disabled={recording} onClick={onOpenFinish}>AI final video</Button>
          </StudioCanvasTooltip>
        </div>
        <div className={`director-toolbar__more${moreOpen ? ' is-open' : ''}`}>
          <div id="director-toolbar-more-tray" className="director-toolbar__more-tray" aria-hidden={!moreOpen} inert={!moreOpen}>
            <label className="director-toolbar__switch">
              Semi-transparent
              <Switch
                size="small"
                checked={scene.viewportPrefs?.shading === 'xray'}
                onChange={(checked) =>
                  onChange({ ...scene, viewportPrefs: { ...scene.viewportPrefs!, shading: checked ? 'xray' : 'solid' } })
                }
              />
            </label>
            <label className="director-toolbar__switch">
              Name tags
              <Switch
                size="small"
                checked={scene.viewportPrefs?.showNameplates}
                onChange={(showNameplates) =>
                  onChange({ ...scene, viewportPrefs: { ...scene.viewportPrefs!, showNameplates } })
                }
              />
            </label>
          </div>
          <Button
            size="small"
            className={`director-toolbar__expand${moreOpen ? ' is-active' : ''}`}
            aria-label={moreOpen ? 'Collapse extra tools' : 'Expand extra tools'}
            aria-expanded={moreOpen}
            aria-controls="director-toolbar-more-tray"
            onClick={() => setMoreOpen((open) => !open)}
          >
            {moreOpen ? <LeftOutlined /> : <RightOutlined />}
          </Button>
        </div>
      </div>
      <StudioCanvasTooltip title="Open 3D previz tutorial">
        <Button size="small" type="text" className="director-toolbar__help" icon={<QuestionCircleOutlined />}
          aria-label="Open 3D previz tutorial" onClick={openTutorial} />
      </StudioCanvasTooltip>
      <Tour
        open={step >= 0}
        current={Math.max(0, step)}
        onChange={index => {
          if (STEPS[index]?.target === 'ruler' || STEPS[index]?.target === 'playback') onOpenTimeline()
          setStep(index)
        }}
        onClose={close}
        onFinish={() => finish('completed')}
        steps={STEPS.map(({ title, description, target }, index) => ({
          title,
          description,
          target: () => {
            const stage = toolbar.current?.closest('.director-stage')
            return stage?.querySelector<HTMLElement>('[data-previz-step="' + target + '"]')
              ?? toolbar.current!
          },
          nextButtonProps: { children: index === STEPS.length - 1 ? 'Start practicing' : 'Next' },
          prevButtonProps: { children: 'Previous' },
        }))}
      />
    </div>
  )
}
