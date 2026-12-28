import { MAX_AUDIO_TRACKS } from '../preview/audioMix'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Mic } from 'lucide-react'
import { useDemoPersonalize } from '../DemoPersonalizeProvider'
import { discoveredVariables } from '../profileSuggestions'
import { fitSpeech, suggestSpeechScripts } from '../speechScripts'
import { runSpokenLineQa } from '../localAI/qa/spokenLineQa'
import { paidReport, startPaidWatch } from '../localAI/qa/paidWatch'
import { shortenCandidates } from '../localAI/fitting/shortenLine'
import { SpokenLineQaList } from './SpokenLineQaList'
import { usePlanTone } from '../planUiStore'
import { C, badgeStyle, chipStyle, hintStyle, inputStyle, labelStyle, panelStyle, primaryButtonStyle, secondaryButtonStyle } from './tokens'
import { listVariables, profileFromClient, validateTemplates, PREVIEW_DATA } from '../registry/variableRegistry'
import { KOKORO_VOICES, VoiceError } from '../localAI/voice/LocalVoiceEngine'
import { speakLine, LineError, type SpokenLine } from '../localAI/speech/speakLine'
import { PROVIDER_IDS, providerDef, voicesFor, modelStatus, checkChoice, languageName, isRtl } from '../localAI/speech/speechRegistry'
import { loadEntries, saveEntries, parseEntries } from '../localAI/speech/pronunciationDictionary.js'
import { encodeWav } from '../localAI/runtime/wav'
import { useLocalVoice } from '../localAI/voice/useLocalVoice'
import type { PronunciationDict } from '../localAI/voice/pronunciation'
import { TranscriptVariableEditor } from './TranscriptVariableEditor'
import { LipSyncPanel } from './LipSyncPanel'
import { DubPanel } from './DubPanel'
import { silenceTracks } from './mixMute'
import { clearSalesHandoff, peekSalesHandoff, subscribeSalesHandoff, type VideoScriptHandoff } from '@/src/lib/smartsales/handoffs'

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
let draft: { script: string; voice: string; speed: number; pron: string; provider?: string; language?: string } | null = null

/** Puts a reviewed line into the spoken-line box (open or not). Text only: nothing is spoken or generated until the person presses Generate. */
export function setSpokenScriptDraft(text: string): void {
  draft = { ...draft, script: text, voice: draft?.voice ?? KOKORO_VOICES[0].id, speed: draft?.speed ?? 1, pron: draft?.pron ?? '' }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('spoken-script-draft', { detail: text }))
}

/** The video's length in seconds, read from its metadata in the browser. Null until known (or when it cannot be read). */
function useVideoSeconds(url: string | undefined): number | null {
  const [sec, setSec] = useState<number | null>(null)
  useEffect(() => {
    setSec(null)
    if (!url || typeof document === 'undefined') return
    const v = document.createElement('video')
    v.preload = 'metadata'
    const done = () => { if (Number.isFinite(v.duration) && v.duration > 0) setSec(v.duration) }
    v.addEventListener('loadedmetadata', done)
    v.src = url
    return () => { v.removeEventListener('loadedmetadata', done); v.removeAttribute('src'); v.load?.() }
  }, [url])
  return sec
}

export function SpokenPersonalizationPanel({ defaultOpen = false }: { defaultOpen?: boolean } = {}): React.JSX.Element {
  const { clientForm = {}, discoveredProfile = null, addAudioTrack, previewSettings, previewVideo, updatePreviewComposition } = useDemoPersonalize()
  const mixRef = useRef(previewSettings?.audioTracks)
  mixRef.current = previewSettings?.audioTracks
  const { engine, state, ensure } = useLocalVoice()
  const [open, setOpen] = useState(defaultOpen)
  const [script, setScript] = useState(draft?.script ?? DEFAULT_SCRIPT)
  const [provider, setProvider] = useState(draft?.provider ?? 'kokoro')
  const [language, setLanguage] = useState(draft?.language ?? 'en')
  const [voice, setVoice] = useState(draft?.voice ?? KOKORO_VOICES[0].id)
  const [pause, setPause] = useState(0.3)
  const [volume, setVolume] = useState(1)
  const [asWritten, setAsWritten] = useState(false)
  const [saved, setSaved] = useState(0)
  const abortRef = useRef<AbortController | null>(null)
  const [speed, setSpeed] = useState(draft?.speed ?? 1)
  const [pron, setPron] = useState(draft?.pron ?? '')
  const [useSample, setUseSample] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<SpokenLine | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [added, setAdded] = useState(false)
  const [resultKey, setResultKey] = useState('')
  const scriptRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { startPaidWatch() }, [])
  // "Use as personalized video script" from SmartSales AI: offered here, applied only when the person presses the button.
  const [salesScript, setSalesScript] = useState<VideoScriptHandoff | null>(() => peekSalesHandoff('video-script'))
  useEffect(() => subscribeSalesHandoff(() => setSalesScript(peekSalesHandoff('video-script'))), [])
  useEffect(() => {
    const on = (e: Event) => { const t = (e as CustomEvent<string>).detail; if (typeof t === 'string') { setScript(t); setOpen(true) } }
    window.addEventListener('spoken-script-draft', on)
    return () => window.removeEventListener('spoken-script-draft', on)
  }, [])

  const [tone] = usePlanTone()
  const profile = useMemo(() => profileFromClient(clientForm as never, discoveredVariables(discoveredProfile, clientForm as never, new Date(), tone)), [clientForm, discoveredProfile, tone])
  const videoSec = useVideoSeconds(previewVideo?.url)
  // Reviewable lines from the website's own facts, in the tone a person chose. Plain text: nothing is spoken until Preview speech.
  const suggested = useMemo(() => {
    const c = clientForm as { businessName?: string; productService?: string; offer?: string; website?: string; location?: string; phone?: string }
    return suggestSpeechScripts({
      business: c.businessName || discoveredProfile?.name || undefined,
      item: c.productService?.split(',')[0]?.trim() || discoveredProfile?.services?.[0]?.name || discoveredProfile?.products?.[0]?.name || undefined,
      offer: c.offer || (discoveredProfile?.offers ?? []).find((o) => !o.valid_until || Date.parse(o.valid_until) >= Date.now())?.text || undefined,
      website: c.website, location: c.location, phone: c.phone, slogan: discoveredProfile?.brand?.slogan ?? undefined, tone,
    })
  }, [clientForm, discoveredProfile, tone])
  const missing = useMemo(() => validateTemplates([script], profile).filter((i) => i.severity === 'missing'), [script, profile])
  const variables = useMemo(() => listVariables().filter((v) => v.kind === 'text'), [])
  // everything the generated speech was made from; if any of it changes, the audio no longer says what the preview shows
  useEffect(() => { draft = { script, voice, speed, pron, provider, language } }, [script, voice, speed, pron, provider, language])
  const inputKey = JSON.stringify([script, profile, provider, language, voice, speed, pron, useSample, pause, volume, asWritten, saved])
  const stale = !!result && resultKey !== inputKey
  const fit = result && !result.preview ? fitSpeech(result.durationSec, videoSec, speed) : null
  // the same audio that would be added to the video, for the optional lip-sync step
  const speechBlob = useMemo(() => (result ? encodeWav(result.samples, result.sampleRate) : null), [result])
  // shorter wording (low-value words only; names, numbers, web addresses, {{variables}} and the business name stay) when the line is longer than the video
  const shorter = useMemo(() => {
    if (!fit || fit.fits) return null
    const keep = [(clientForm as { businessName?: string }).businessName ?? ''].filter(Boolean)
    const c = shortenCandidates(script, { language, keep })
    return c.length ? c[c.length - 1] : null
  }, [fit, script, language, clientForm])
  // the quality list reads this exact audio and line; it is recomputed whenever they change
  const qa = useMemo(() => {
    if (!result) return null
    return runSpokenLineQa({
      writtenText: result.writtenText, spokenText: result.spokenText, applied: result.applied, samples: result.samples, sampleRate: result.sampleRate, preview: result.preview,
      asWritten, entries: [...loadEntries(), ...parseEntries(pron, { layer: 'project' }).entries], videoSec, speed, paid: paidReport(),
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, videoSec])
  const def = providerDef(provider)!
  // before the engine exists (a fresh page load) the stored consent decides, so an already downloaded model is never asked for again
  const kokoroConsent = state?.consent ?? modelStatus('kokoro', '').state === 'downloaded'
  const downloading = provider === 'kokoro' && state?.status === 'downloading'
  const consent = provider === 'kokoro' ? kokoroConsent : true // a Piper, Supertonic or HeadTTS voice asks for its own one-time download when it is first used
  const voices = voicesFor(provider, language)
  const choice = checkChoice({ provider, voice, language })
  const status = modelStatus(provider, voice)
  const chooseProvider = (id: string) => {
    const d = providerDef(id)!
    const lang = d.languages.some(([c]) => c === language) ? language : 'en'
    setProvider(id); setLanguage(lang); setVoice(voicesFor(id, lang).some(([v]) => v === voice) ? voice : (voicesFor(id, lang).find(([v]) => v === d.defaultVoice) ?? voicesFor(id, lang)[0])[0])
    setSpeed((x) => Math.min(d.speed[1], Math.max(d.speed[0], x)))
  }
  const chooseLanguage = (lang: string) => { setLanguage(lang); const list = voicesFor(provider, lang); if (!list.some(([v]) => v === voice)) setVoice(list[0]?.[0] ?? voice) }
  const saveToDictionary = () => {
    const mine = parseEntries(pron, { layer: 'global' }).entries
    if (!mine.length) { setError('Write a pronunciation first, one per line: Name = how to say it.'); return }
    const keep = loadEntries().filter((e: { written: string; layer?: string }) => !(e.layer === 'global' && mine.some((m: { written: string }) => m.written.toLowerCase() === e.written.toLowerCase())))
    saveEntries([...keep, ...mine]); setSaved((n) => n + 1); setError(null)
  }

  const pickSuggestedLine = (text: string) => {
    const mine = script.trim() !== '' && script !== DEFAULT_SCRIPT && !suggested.scripts.some((x) => x.text === script.trim())
    setScript(mine ? `${script.trim()} ${text}` : text)
  }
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
  const voiceLine = (again?: number[]) => run('speak', async () => {
    const spokenFrom = inputKey
    const ctl = new AbortController(); abortRef.current = ctl
    const e = provider === 'kokoro' ? await ensure() : null
    try {
      const r = await speakLine({ script, profile, provider, voice, language, speed, pauseSec: pause, volume, pronunciationText: pron, noDictionary: asWritten, preview: useSample, again, businessName: (clientForm as { businessName?: string }).businessName }, {
        signal: ctl.signal,
        onProgress: (m) => setBusy(m),
        releaseKokoro: () => engine?.release(),
        kokoro: async (req, signal) => { signal?.addEventListener('abort', () => e!.cancelAll(), { once: true }); const out = await e!.synthesize({ script: req.text, profile: null, voice: req.voice, speed: req.speed, preview: false }); return { samples: out.samples, sampleRate: out.sampleRate } },
      })
      if (url) URL.revokeObjectURL(url)
      setResult(r); setResultKey(spokenFrom); setAdded(false); setUrl(URL.createObjectURL(encodeWav(r.samples, r.sampleRate)))
    } catch (err) { if (err instanceof LineError && err.code === 'cancelled') return; throw err }
    finally { abortRef.current = null }
  })
  const preview = () => voiceLine()
  const addToVideo = () => run('add', async () => {
    if (!result || stale) return
    if ((previewSettings?.audioTracks?.length ?? 0) + (previewVideo?.audioUrl && !previewSettings?.audioTracks?.length ? 1 : 0) >= MAX_AUDIO_TRACKS) throw new Error(`The audio mix is full (${MAX_AUDIO_TRACKS} tracks). Remove one in the Audio mix first.`)
    if (fit && !fit.fits && !globalThis.confirm?.(`This speech is ${result.durationSec.toFixed(1)}s but the video is ${videoSec?.toFixed(1)}s, so the end will be cut off. Add it anyway? (You can speed it up or shorten the line instead.)`)) return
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
    await addAudioTrack(new File([encodeWav(result.samples, result.sampleRate)], `Spoken ${result.spokenText.slice(0, 24)}.wav`, { type: 'audio/wav' }), 'voiceover')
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
          {provider === 'kokoro' && !kokoroConsent && !downloading && (
            <div data-testid="spoken-download" style={{ border: `1px solid ${C.border}`, borderRadius: 8, padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ fontSize: 11, color: C.text }}>This needs a one-time {MODEL_MB} MB voice model (Kokoro, Apache-2.0), downloaded to this browser only when you press the button.</div>
              <button type="button" data-testid="spoken-download-btn" disabled={busy !== null} onClick={() => void download()} style={{ ...primaryButtonStyle, minHeight: 30, fontSize: 11 }}>Download voice model</button>
            </div>
          )}
          {downloading && <div role="status" data-testid="spoken-progress" style={hintStyle}>{state?.message} {Math.round((state?.progress ?? 0) * 100)}%</div>}
          <label style={labelStyle} htmlFor="spoken-script">Script</label>
          <textarea ref={scriptRef} id="spoken-script" data-testid="spoken-script" value={script} onChange={(e) => setScript(e.target.value)} rows={3} style={{ ...inputStyle, padding: 8, resize: 'vertical' }} />
          {salesScript && (
            <div data-testid="spoken-sales-script" style={{ border: `1px solid ${C.border}`, borderRadius: 8, padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={hintStyle}>From your SmartSales AI pitch for {salesScript.businessName}. It uses the {'{{first_name}}'} and {'{{business_name}}'} variables and states no fact about the business{salesScript.provenance.assumed.length ? '; the industry point in it is an assumption, so check it fits' : ''}.</div>
              <div data-testid="spoken-sales-script-text" style={{ fontSize: 11, color: C.text }}>{salesScript.script}</div>
              <button type="button" data-testid="spoken-use-sales-script" onClick={() => { setScript(salesScript.script); setOpen(true); clearSalesHandoff('video-script'); setSalesScript(null) }} style={{ ...secondaryButtonStyle, minHeight: 28, fontSize: 11, alignSelf: 'flex-start' }}>Use script from SmartSales AI</button>
            </div>
          )}
          {suggested.scripts.length > 0 && (
            <div data-testid="spoken-suggestions" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={hintStyle}>Lines from their website, in {suggested.wording}. Pick one to edit; nothing is spoken until you press Preview speech.</div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {suggested.scripts.map((x) => (
                  <button key={x.id} type="button" data-testid={`spoken-line-${x.id}`} title={x.text} onClick={() => pickSuggestedLine(x.text)} style={{ ...chipStyle(script.trim() === x.text), minHeight: 24, fontSize: 10 }}>{x.label}</button>
                ))}
              </div>
            </div>
          )}
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <select data-testid="spoken-insert" aria-label="Insert a variable" value="" onChange={(e) => { if (e.target.value) insert(e.target.value) }} style={{ ...inputStyle, minHeight: 26, width: 'auto', fontSize: 11 }}>
              <option value="">Insert variable…</option>{variables.map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}
            </select>
            <select data-testid="spoken-provider" aria-label="Voice engine" value={provider} onChange={(e) => chooseProvider(e.target.value)} style={{ ...inputStyle, minHeight: 26, width: 'auto', fontSize: 11 }}>{PROVIDER_IDS.map((id) => <option key={id} value={id}>{providerDef(id)!.title}</option>)}</select>
            {def.languages.length > 1 && <select data-testid="spoken-language" aria-label="Language" value={language} onChange={(e) => chooseLanguage(e.target.value)} dir={isRtl(language) ? 'rtl' : undefined} style={{ ...inputStyle, minHeight: 26, width: 'auto', fontSize: 11 }}>{def.languages.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>}
            <select data-testid="spoken-voice" aria-label="Voice" value={voice} onChange={(e) => setVoice(e.target.value)} style={{ ...inputStyle, minHeight: 26, width: 'auto', maxWidth: 260, fontSize: 11 }}>{voices.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
            <label style={{ fontSize: 10, color: C.muted2, display: 'flex', alignItems: 'center', gap: 4 }}>Speed
              <input data-testid="spoken-speed" type="number" aria-label="Speech speed" min={def.speed[0]} max={def.speed[1]} step={0.05} value={speed} onChange={(e) => setSpeed(Math.min(def.speed[1], Math.max(def.speed[0], Number(e.target.value) || 1)))} style={{ ...inputStyle, minHeight: 26, width: 64, padding: '0 6px', fontSize: 11 }} />
            </label>
            <label style={{ fontSize: 10, color: C.muted2, display: 'flex', alignItems: 'center', gap: 4 }} title="Real silence between sentences">Pause (s)
              <input data-testid="spoken-pause" type="number" aria-label="Pause between sentences in seconds" min={0} max={3} step={0.1} value={pause} onChange={(e) => setPause(Math.min(3, Math.max(0, Number(e.target.value) || 0)))} style={{ ...inputStyle, minHeight: 26, width: 56, padding: '0 6px', fontSize: 11 }} />
            </label>
            <label style={{ fontSize: 10, color: C.muted2, display: 'flex', alignItems: 'center', gap: 4 }}>Volume
              <input data-testid="spoken-volume" type="range" aria-label="Voice volume" min={0} max={2} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} style={{ width: 80 }} />
              <span style={{ minWidth: 28 }}>{Math.round(volume * 100)}%</span>
            </label>
          </div>
          {!choice.ok && <div role="alert" data-testid="spoken-choice" style={{ color: '#fca5a5', fontSize: 11 }}>{choice.reason}</div>}
          <div data-testid="spoken-engine-card" style={hintStyle}>
            {def.title}: {[def.modelName, def.licence].filter(Boolean).join(', ')}. {status.state === 'downloaded' ? 'Downloaded to this browser.' : `Needs a one-time ${status.sizeMB} MB download, asked before it starts.`} Free: nothing is sent to a paid service{language !== 'en' ? `; speaking ${languageName(language)}` : ''}.
          </div>
          <label style={labelStyle} htmlFor="spoken-pron">Pronunciation (one per line: Name = how to say it)</label>
          <textarea id="spoken-pron" data-testid="spoken-pron" value={pron} onChange={(e) => setPron(e.target.value)} rows={2} placeholder="Nguyen = win" style={{ ...inputStyle, padding: 8, resize: 'vertical', fontSize: 11 }} />
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <button type="button" data-testid="spoken-dict-save" onClick={saveToDictionary} style={{ ...chipStyle(false), minHeight: 22, fontSize: 10 }} title="Keeps these for every line in this browser. The written line is never changed.">Save to my dictionary</button>
            <label style={{ fontSize: 10, color: C.muted2, display: 'flex', alignItems: 'center', gap: 4 }}><input data-testid="spoken-as-written" type="checkbox" checked={asWritten} onChange={(e) => setAsWritten(e.target.checked)} />Hear it as written (no dictionary)</label>
            {loadEntries().length > 0 && <span data-testid="spoken-dict-count" style={hintStyle}>{loadEntries().length} saved</span>}
          </div>
          {missing.length > 0 && (
            <div role="alert" data-testid="spoken-missing" style={{ color: '#fca5a5', fontSize: 11 }}>
              Missing: {missing.map((m) => m.key).join(', ')}. Fill these in the business details, or{' '}
              <button type="button" data-testid="spoken-sample" aria-pressed={useSample} onClick={() => setUseSample((v) => !v)} style={{ ...chipStyle(useSample), minHeight: 22, fontSize: 10 }}>preview with sample data</button>
              {useSample && <span style={hintStyle}> (e.g. {PREVIEW_DATA.firstName}, {PREVIEW_DATA.businessName})</span>}
            </div>
          )}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" data-testid="spoken-preview-btn" disabled={busy !== null || downloading || (missing.length > 0 && !useSample) || !consent} onClick={() => void preview()} style={{ ...secondaryButtonStyle, minHeight: 30, fontSize: 11, padding: '0 12px', borderColor: C.cyan, color: C.cyan }}>{busy && busy !== 'download' && busy !== 'add' ? 'Speaking…' : 'Preview speech'}</button>
            {busy && busy !== 'add' && <button type="button" data-testid="spoken-cancel" onClick={() => { abortRef.current?.abort(); engine?.cancelAll() }} style={{ ...secondaryButtonStyle, minHeight: 30, fontSize: 11 }}>Cancel</button>}
            <button type="button" data-testid="spoken-add-btn" disabled={!result || stale || result.preview || busy !== null} title={result?.preview ? 'Sample-data previews cannot be added to the video' : stale ? 'The script or details changed. Preview the speech again first.' : undefined} onClick={() => void addToVideo()} style={{ ...secondaryButtonStyle, minHeight: 30, fontSize: 11, padding: '0 12px' }}>Add to video as voiceover</button>
          </div>
          {result && url && (
            <div data-testid="spoken-result" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <audio data-testid="spoken-audio" controls src={url} style={{ width: '100%' }} />
              <div style={hintStyle}>“{result.spokenText}” · {result.durationSec.toFixed(1)}s{result.fromCache ? ' · from cache' : ''}{result.words ? ` · ${result.words.length} word times from the voice` : ''}{result.preview ? ' · sample data' : ''}{added ? ' · added to the audio mix' : ''}</div>
              {result.applied.length > 0 && <div data-testid="spoken-applied" style={hintStyle}>Said differently from how it is written: {result.applied.map((a) => `${a.written} → ${a.spoken}`).join(', ')}</div>}
              {result.sentences.length > 1 && (
                <ol data-testid="spoken-sentences" style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {result.sentences.map((x, i) => (
                    <li key={i} style={hintStyle}>{x.text} <span>({(x.endSec - x.startSec).toFixed(1)}s{x.reused ? ', kept' : ''})</span>{' '}
                      <button type="button" data-testid={`spoken-again-${i}`} disabled={busy !== null} onClick={() => void voiceLine([i])} style={{ ...chipStyle(false), minHeight: 20, fontSize: 10 }} title="Voice only this sentence again; the others are kept">Voice again</button>
                    </li>
                  ))}
                </ol>
              )}
              {fit && !fit.fits && (
                <div role="alert" data-testid="spoken-overrun" style={{ color: '#fcd34d', fontSize: 11 }}>
                  This speech is {result.durationSec.toFixed(1)}s, {fit.overBySec}s longer than the video ({videoSec?.toFixed(1)}s), so the end would be cut off.{' '}
                  {fit.speed
                    ? <button type="button" data-testid="spoken-fit-speed" onClick={() => setSpeed(fit.speed!)} style={{ ...chipStyle(false), minHeight: 22, fontSize: 10 }}>Speed up to {fit.speed}× then preview again</button>
                    : <>Even the fastest speed is too slow, so shorten the line (the “Closing” or “Introduction” lines above are shorter).</>}
                  {shorter && <>{' '}<button type="button" data-testid="spoken-shorten" onClick={() => setScript(shorter.text)} title={`Takes out: ${shorter.removed.join(', ')}. Names, numbers, web addresses and {{variables}} are never touched.`} style={{ ...chipStyle(false), minHeight: 22, fontSize: 10 }}>Use shorter wording (drops {shorter.removed.join(', ')}) then preview again</button></>}
                </div>
              )}
              {qa && !stale && <SpokenLineQaList checks={qa} />}
              {stale && <div role="status" data-testid="spoken-stale" style={{ color: '#fcd34d', fontSize: 11 }}>The script or business details changed. Preview the speech again before adding it.</div>}
            </div>
          )}
          {error && <div role="alert" data-testid="spoken-error" style={{ color: '#fca5a5', fontSize: 11 }}>{error}</div>}
          <p data-testid="spoken-cost" style={{ ...hintStyle, margin: 0 }}>
            What this uses: the free voice you chose (Kokoro, Piper, Supertonic or HeadTTS) runs in your browser, so it costs no credits and starts only when you press Preview speech. Matching the lips to this speech is a separate step below that uses credits on your MuAPI account; its cost is shown first and it only starts when you press Start. Dubbing into another language is its own step below. It uses credits on the same account, shows the provider's estimate first and only starts when you press Start (the local voices are English only, so a dub comes from the provider).
          </p>
          <p style={{ ...hintStyle, margin: 0 }}>Synthetic voice: the audio is AI generated and sounds like the chosen voice, not the person in your video. Voice cloning is not done by this local voice; the dubbing step below clones the voice in your video through the provider, with your confirmation.</p>
          {result && !result.preview && <LipSyncPanel audio={speechBlob} sampleAudio={!!result.preview} stale={stale} speechSec={result.durationSec} videoSec={videoSec} />}
          <DubPanel videoSec={videoSec} audio={result && !result.preview ? speechBlob : null} sampleAudio={!!result?.preview} stale={stale} speechSec={result?.durationSec} onPersonalizedApplied={() => silenceTracks(() => mixRef.current, updatePreviewComposition, (mixRef.current ?? []).filter((t) => t.kind === 'voiceover').map((t) => t.id))} />
          <TranscriptVariableEditor profile={profile} />
        </div>
      )}
    </div>
  )
}
