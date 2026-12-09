import { useCallback, useEffect, useRef, useState } from 'react'
import { LocalVoiceEngine, type VoiceModelManager } from './LocalVoiceEngine'
import { idbStore } from './voiceCache'

export interface LocalVoiceModelState { status: string; consent: boolean; cached: boolean; progress: number; message: string; error?: string }

/**
 * Lazily creates the shared LocalVoiceEngine. Nothing is imported or downloaded until `ensure()` is called by a user action;
 * opening the modal never loads a model. The model manager is the app-wide one from CineGen (consent, cache, cancel, WebGPU->WASM fallback).
 */
// One engine per page. A panel that unmounts (the visitor moves to the next step and back) must not forget that the model is
// already downloaded and agreed to, or it would ask for the 93 MB again.
let sharedEngine: LocalVoiceEngine | null = null

export function useLocalVoice() {
  const engineRef = useRef<LocalVoiceEngine | null>(sharedEngine)
  const [engine, setEngine] = useState<LocalVoiceEngine | null>(sharedEngine)
  const [state, setState] = useState<LocalVoiceModelState | null>(sharedEngine ? { ...sharedEngine.modelState() } : null)

  const ensure = useCallback(async (): Promise<LocalVoiceEngine> => {
    if (engineRef.current) return engineRef.current
    const { getAudioModelManager } = await import('../runtime/audio-runtime')
    const manager = getAudioModelManager() as unknown as VoiceModelManager
    const e = new LocalVoiceEngine({ manager, cache: idbStore() })
    engineRef.current = e
    sharedEngine = e
    setEngine(e)
    setState(e.modelState())
    return e
  }, [])

  useEffect(() => {
    if (!engine) return
    return engine.subscribe(() => setState({ ...engine.modelState() }))
  }, [engine])

  useEffect(() => () => engineRef.current?.cancelAll(), [])

  return { engine, state, ensure }
}

/** Test hook: forget the shared engine. */
export function __resetLocalVoice(): void { sharedEngine = null }
