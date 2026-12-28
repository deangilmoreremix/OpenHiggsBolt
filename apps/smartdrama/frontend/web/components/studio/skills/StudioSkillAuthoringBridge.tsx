'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { AssistantModule } from '@/types/assistant-api'
import { SKILL_CREATOR_CODE, skillAuthoringPrompt } from '@/utils/studio/canvasSkillAuthoring'
import { useStudioSkillWorkspace } from './StudioSkillWorkspaceProvider'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'
import { StudioIconGlyph } from '@/components/studio/theme/StudioIconGlyph'
import './studio-skill-authoring.css'

/** Prepares the existing composer; only the user's Send starts a billable run. */
export function StudioSkillAuthoringBridge({
  moduleCode,
  ready,
  locked,
  sessionId,
  checkAvailability,
  prepareSwitch,
  onUniversal,
  onSelect,
  insertPrompt,
  currentText
}: {
  moduleCode: AssistantModule
  ready: boolean
  locked: boolean
  sessionId: string
  checkAvailability: () => Promise<boolean>
  prepareSwitch: () => Promise<boolean>
  onUniversal: () => void
  onSelect: (code: string) => void
  insertPrompt: (text: string) => void
  currentText: string
}) {
  const workspace = useStudioSkillWorkspace()
  const request = workspace?.request
  const [result, setResult] = useState<{ request: typeof request; status: 'checking' | 'unavailable' | 'failed'; error?: string } | null>(null)
  const epoch = useRef(0)
  const [retry, setRetry] = useState(0)
  // Callback identities change with the composer. Read their latest values after
  // every await without restarting preparation on typing or unrelated renders.
  const latest = useRef({ workspace, prepareSwitch, checkAvailability, onUniversal, onSelect, insertPrompt, currentText, ready, locked, sessionId, moduleCode })
  useLayoutEffect(() => {
    latest.current = { workspace, prepareSwitch, checkAvailability, onUniversal, onSelect, insertPrompt, currentText, ready, locked, sessionId, moduleCode }
  })
  useEffect(() => {
    if (!request || !ready || locked) return
    const token = ++epoch.current
    const active = () => token === epoch.current && latest.current.workspace?.request === request
      && latest.current.sessionId === sessionId && latest.current.moduleCode === moduleCode && latest.current.ready && !latest.current.locked
    setResult({ request, status: 'checking' })
    void (async () => {
      if (!(await latest.current.prepareSwitch())) {
        if (active()) setResult({ request, status: 'failed', error: 'Question draft unsaved; handle it and retry.' })
        return
      }
      if (!active()) return
      if (moduleCode !== 'UNIVERSAL') {
        latest.current.onUniversal()
        return
      }
      // Creation must use a fresh, authorized main-Agent catalog, not a cached
      // boolean from before the entry was clicked. Never synthesize a Skill.
      const available = await latest.current.checkAvailability()
      if (!active()) return
      if (!available) {
        setResult({ request, status: 'unavailable' })
        return
      }
      const prompt = skillAuthoringPrompt(request.material)
      if (latest.current.currentText.length + prompt.length + 2 > 100000) {
        setResult({ request, status: 'failed', error: 'Input plus authoring material is too long; shorten and retry.' })
        return
      }
      latest.current.onSelect(SKILL_CREATOR_CODE)
      latest.current.insertPrompt(prompt)
      latest.current.workspace?.consume(request.id)
      setResult(null)
    })().catch((cause) => {
      if (active()) setResult({ request, status: 'failed', error: cause instanceof Error ? cause.message : 'Failed to prepare authoring input, retry' })
    })
    return () => {
      if (epoch.current === token) epoch.current = token + 1
    }
  }, [
    request,
    ready,
    locked,
    moduleCode,
    retry,
    sessionId
  ])
  if (!request) return null
  const state = result?.request === request ? result : null
  const blocked = !locked && ready && (state?.status === 'unavailable' || state?.status === 'failed')
  const title = locked ? 'Current creation not finished' : state?.status === 'unavailable' ? 'Authoring assistant unavailable' : state?.status === 'failed' ? 'Authoring setup incomplete' : 'Preparing Skill authoring'
  const description = locked ? 'Continues after this creation ends; input and imports are kept.'
    : state?.status === 'unavailable' ? 'The all-round assistant doesn\'t offer this; refresh and retry.'
    : state?.error || 'Checking capabilities; you send to start when ready.'
  return (
    <section className="canvas-skill-authoring" aria-label="Skill authoring setup">
      <span className="canvas-skill-authoring__icon" aria-hidden="true"><StudioIconGlyph name="skill" /></span>
      <div className="canvas-skill-authoring__copy" role="status" aria-live="polite" aria-atomic="true">
        <p className={!locked && !blocked ? 'canvas-assistant-status-shimmer' : undefined}>{title}</p>
        <small>{description}</small>
      </div>
      <div className="canvas-skill-authoring__actions">
        {blocked ? <StudioCanvasTooltip title={state?.status === 'unavailable' ? 'Recheck the capability catalog; if still unavailable, ask an admin to check the assistant\'s release and Skill bindings' : 'Keep material and prepare again'}>
          <button type="button" className="canvas-skill-authoring__retry" onClick={() => setRetry(value => value + 1)}><StudioIconGlyph name="reconnect" />Refresh and retry</button>
        </StudioCanvasTooltip> : null}
        <StudioCanvasTooltip title="Cancel this setup and keep chat input">
          <button type="button" className="canvas-skill-authoring__cancel" aria-label="Cancel setup" onClick={() => workspace?.consume(request.id)}><StudioIconGlyph name="close" /></button>
        </StudioCanvasTooltip>
      </div>
    </section>
  )
}
