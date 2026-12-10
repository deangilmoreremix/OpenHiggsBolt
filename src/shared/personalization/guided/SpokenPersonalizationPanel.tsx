import { MAX_AUDIO_TRACKS } from '../preview/audioMix'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Mic } from 'lucide-react'
import { useDemoPersonalize } from '../DemoPersonalizeProvider'
import { discoveredVariables } from '../profileSuggestions'
import { C, badgeStyle, chipStyle, hintStyle, inputStyle, labelStyle, panelStyle, primaryButtonStyle, secondaryButtonStyle } from './tokens'
import { listVariables, profileFromClient, validateTemplates, PREVIEW_DATA } from '../registry/variableRegistry'
import { KOKORO_VOICES, VoiceError, type SynthesizeResult } from '../localAI/voice/LocalVoiceEngine'
import { useLocalVoice } from '../localAI/voice/useLocalVoice'
import type { PronunciationDict } from '../localAI/voice/pronunciation'
import { TranscriptVariableEditor } from './TranscriptVariableEditor'

const DEFAULT_SCRIPT = 'Hi {{first_name}}, I made this video for {{business_name}}.'
const MODEL_MB = 93

/** "Nguyen = win" per line to a dictionary. */
export function parsePronunciations(text: string): PronunciationDict {
  const out: PronunciationDict = {}
  for (const line of text.split('\n')) {
    const i = line.indexOf('=')
    if (i > 0 && line.slice(0, i).trim() && line.slice(i + 1).trim()) out[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
  return out
}

/**
 * Spoken personalization: write a line with the same {{variables}} the overlays and captions use, pick a free local voice, preview it, and add it to the
 * existing audio mix as a voiceover (so the preview and the browser export mix it identically). Runs in the browser: no credits, nothing uploaded.
 * The voice is synthetic and labelled; voice cloning is not offered (no validated local engine).
 */
// What the visitor typed survives going to the next step and back (the panel unmounts when the step changes).
let draft: { script: string; voice: string; speed: number; pron: string } | null = null

/** Puts a reviewed line into the spoken-line box (open or not). Text only: nothing is spoken or generated until the person presses Generate. */
export function setSpokenScriptDraft(text: string): void {
  draft = { script: text, voice: draft?.voice ?? KOKORO_VOICES[0].id, speed: draft?.speed ?? 1, pron: draft?.pron ?? '' }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('spoken-script-draft', { detail: text }))
}

export function SpokenPersonalizationPanel({ defaultOpen = false }: { defaultOpen?: boolean } = {}): React.JSX.Element {
  const { clientForm = {}, discoveredProfile = null, addAudioTrack, previewSettings, previewVideo } = useDemoPersonalize()
  const { engine, state, ensure } = useLocalVoice()
  const [open, setOpen] = useState(defaultOpen)
  const [script, setScript] = useState(draft?.script ?? DEFAULT_SCRIPT)
  const [voice, setVoice] = useState(draft?.voice ?? KOKORO_VOICES[0].id)
  const [speed, setSpeed] = useState(draft?.speed ?? 1)
  const [pron, setPron] = useState(draft?.pron ?? '')
  const [useSample, setUseSample] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<SynthesizeResult | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [added, setAdded] = useState(false)
  const [resultKey, setResultKey] = useState('')
  const scriptRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const on = (e: Event) => { const t = (e as CustomEvent<string>).detail; if (typeof t === 'string') { setScript(t); setOpen(true) } }
    window.addEventListener('spoken-script-draft', on)
    return () => window.removeEventListener('spoken-script-draft', on)
  }, [])

  const profile = useMemo(() => profileFromClient(clientForm as never, discoveredVariables(discoveredProfile, clientForm as never)), [clientForm, discoveredProfile])
  const missing = useMemo(() => validateTemplates([script], profile).filter((i) => i.severity === 'missing'), [script, profile])
  const variables = useMemo(() => listVariables().filter((v) => v.kind === 'text'), [])
  // everything the generated speech was made from; if any of it changes, the audio no longer says what the preview shows
  useEffect(() => { draft = { script, voice, speed, pron } }, [script, voice, speed, pron])
  const inputKey = JSON.stringify([script, profile, voice, speed, pron, useSample])
  const stale = !!result && resultKey !== inputKey
  const consent = state?.consent ?? false
  const downloading = state?.status === 'downloading'

  const insert = (key: string) => {
    const el = scriptRef.current, token = `{{${key}}}`
    if (!el) { setScript((s) => `${s} ${token}`); return }
    const a = el.selectionStart ?? script.length, b = el.selectionEnd ?? script.length
    setScript(script.slice(0, a) + token + script.slice(b))
  }
  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label); setError(null)
    try { await fn() } catch (e) { if (e instanceof VoiceError && e.code === 'cancelled') return; setError(e instanceof Error ? e.message : String(e)) } finally { setBusy(null) }
  }
  const download = () => run('download', async () => {
    if (!window.confirm(`Local voices need a one-time ${MODEL_MB} MB download (Kokoro voice model, Apache-2.0) to this browser. The text you type stays on your device. Download now?`)) throw new Error('The voice model was not downloaded.')
    const e = await ensure(); await e.prepare()
  })
  const preview = () => run('speak', async () => {
    const spokenFrom = inputKey
    const e = await ensure()
    const r = await e.synthesize({ script, profile, voice, speed, pronunciations: parsePronunciations(pron), preview: useSample, onProgress: (m) => setBusy(m) })
    if (url) URL.revokeObjectURL(url)
    setResult(r); setResultKey(spokenFrom); setAdded(false); setUrl(URL.createObjectURL(e.toWav(r)))
  })
  const addToVideo = () => run('add', async () => {
    if (!result || !engine || stale) return
    if ((previewSettings?.audioTracks?.length ?? 0) + (previewVideo?.audioUrl && !previewSettings?.audioTracks?.length ? 1 : 0) >= MAX_AUDIO_TRACKS) throw new Error(`The audio mix is full (${MAX_AUDIO_TRACKS} tracks). Remove one in the Audio mix first.`)
    if (!globalThis.confirm?.('Adding this speech to the video saves a copy of the audio to this project\'s storage. Continue?')) return
    // a Recast's own soundtrack lives outside the audio mix and stops playing once any mix track exists, so bring it into the mix first
    const existing = previewSettings?.audioTracks ?? []
    const separate = previewVideo?.audioUrl
    if (separate && existing.length === 0) {
      if (MAX_AUDIO_TRACKS < 2) throw new Error('The audio mix has no room for the video\'s own soundtrack.')
      let blob: Blob
      try { blob = await (await fetch(separate)).blob() } catch { throw new Error('Could not read the video\'s own soundtrack, so the speech was not added (it would have silenced it).') }
      await addAudioTrack(new File([blob], 'Video soundtrack', { type: blob.type || 'audio/mpeg' }), 'music')
    }
    await addAudioTrack(new File([engine.toWav(result)], `Spoken ${result.spokenText.slice(0, 24)}.wav`, { type: 'audio/wav' }), 'voiceover')
    setAdded(true)
  })

  return (
    <div data-testid="spoken-panel" style={{ ...panelStyle, padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Mic size={14} color={C.cyan} aria-hidden />
        <button type="button" data-testid="spoken-toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)} style={{ ...secondaryButtonStyle, minHeight: 28, fontSize: 11, padding: '0 10px', flex: 1, textAlign: 'left' }}>Spoken personalization</button>
        <span style={badgeStyle('green')} title="Runs in your browser: no credits. Audio is only saved to the project when you add it to the video.">Free · local</span>
      </div>
      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {!consent && !downloading && (
            <div data-testid="spoken-download" style={{ border: `1px solid ${C.border}`, borderRadius: 8, padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ fontSize: 11, color: C.text }}>This needs a one-time {MODEL_MB} MB voice model (Kokoro, Apache-2.0), downloaded to this browser only when you press the button.</div>
              <button type="button" data-testid="spoken-download-btn" disabled={busy !== null} onClick={() => void download()} style={{ ...primaryButtonStyle, minHeight: 30, fontSize: 11 }}>Download voice model</button>
            </div>
          )}
          {downloading && <div role="status" data-testid="spoken-progress" style={hintStyle}>{state?.message} {Math.round((state?.progress ?? 0) * 100)}%</div>}
          <label style={labelStyle} htmlFor="spoken-script">Script</label>
          <textarea ref={scriptRef} id="spoken-script" data-testid="spoken-script" value={script} onChange={(e) => setScript(e.target.value)} rows={3} style={{ ...inputStyle, padding: 8, resize: 'vertical' }} />
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <select data-testid="spoken-insert" aria-label="Insert a variable" value="" onChange={(e) => { if (e.target.value) insert(e.target.value) }} style={{ ...inputStyle, minHeight: 26, width: 'auto', fontSize: 11 }}>
              <option value="">Insert variable…</option>{variables.map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}
            </select>
            <select data-testid="spoken-voice" aria-label="Voice" value={voice} onChange={(e) => setVoice(e.target.value)} style={{ ...inputStyle, minHeight: 26, width: 'auto', fontSize: 11 }}>{KOKORO_VOICES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}</select>
            <label style={{ fontSize: 10, color: C.muted2, display: 'flex', alignItems: 'center', gap: 4 }}>Speed
              <input data-testid="spoken-speed" type="number" aria-label="Speech speed" min={0.6} max={1.5} step={0.05} value={speed} onChange={(e) => setSpeed(Math.min(1.5, Math.max(0.6, Number(e.target.value) || 1)))} style={{ ...inputStyle, minHeight: 26, width: 64, padding: '0 6px', fontSize: 11 }} />
            </label>
          </div>
          <label style={labelStyle} htmlFor="spoken-pron">Pronunciation (one per line: Name = how to say it)</label>
          <textarea id="spoken-pron" data-testid="spoken-pron" value={pron} onChange={(e) => setPron(e.target.value)} rows={2} placeholder="Nguyen = win" style={{ ...inputStyle, padding: 8, resize: 'vertical', fontSize: 11 }} />
          {missing.length > 0 && (
            <div role="alert" data-testid="spoken-missing" style={{ color: '#fca5a5', fontSize: 11 }}>
              Missing: {missing.map((m) => m.key).join(', ')}. Fill these in the business details, or{' '}
              <button type="button" data-testid="spoken-sample" aria-pressed={useSample} onClick={() => setUseSample((v) => !v)} style={{ ...chipStyle(useSample), minHeight: 22, fontSize: 10 }}>preview with sample data</button>
              {useSample && <span style={hintStyle}> (e.g. {PREVIEW_DATA.firstName}, {PREVIEW_DATA.businessName})</span>}
            </div>
          )}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" data-testid="spoken-preview-btn" disabled={busy !== null || downloading || (missing.length > 0 && !useSample) || !consent} onClick={() => void preview()} style={{ ...secondaryButtonStyle, minHeight: 30, fontSize: 11, padding: '0 12px', borderColor: C.cyan, color: C.cyan }}>{busy && busy !== 'download' && busy !== 'add' ? 'Speaking…' : 'Preview speech'}</button>
            {busy && busy !== 'add' && <button type="button" data-testid="spoken-cancel" onClick={() => engine?.cancelAll()} style={{ ...secondaryButtonStyle, minHeight: 30, fontSize: 11 }}>Cancel</button>}
            <button type="button" data-testid="spoken-add-btn" disabled={!result || stale || result.preview || busy !== null} title={result?.preview ? 'Sample-data previews cannot be added to the video' : stale ? 'The script or details changed. Preview the speech again first.' : undefined} onClick={() => void addToVideo()} style={{ ...secondaryButtonStyle, minHeight: 30, fontSize: 11, padding: '0 12px' }}>Add to video as voiceover</button>
          </div>
          {result && url && (
            <div data-testid="spoken-result" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <audio data-testid="spoken-audio" controls src={url} style={{ width: '100%' }} />
              <div style={hintStyle}>“{result.spokenText}” · {result.durationSec.toFixed(1)}s{result.fromCache ? ' · from cache' : ''}{result.preview ? ' · sample data' : ''}{added ? ' · added to the audio mix' : ''}</div>
              {stale && <div role="status" data-testid="spoken-stale" style={{ color: '#fcd34d', fontSize: 11 }}>The script or business details changed. Preview the speech again before adding it.</div>}
            </div>
          )}
          {error && <div role="alert" data-testid="spoken-error" style={{ color: '#fca5a5', fontSize: 11 }}>{error}</div>}
          <p style={{ ...hintStyle, margin: 0 }}>Synthetic voice: the audio is AI generated and sounds like the chosen voice, not the person in your video. Voice cloning is not available yet.</p>
          <TranscriptVariableEditor profile={profile} />
        </div>
      )}
    </div>
  )
}
