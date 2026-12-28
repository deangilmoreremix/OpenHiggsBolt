'use client'

import { useEffect, useRef, useState } from 'react'
import { Select, message } from 'antd'
import { AudioPickerModal } from './AudioPickerModal'
import { PersonalVoiceLibrary } from './PersonalVoiceLibrary'
import { HomeSegmented } from '~/components/home/theme/HomeSegmented'
import type { PersonalVoiceAsset } from '~/utils/business/personalVoice'
import iconStartRaw from '~/assets/img/icon/icon_start.svg'
import { assetUrl } from '~/utils/assetUrl'
import { ShimmerImage } from '~/components/common/ShimmerImage'
import { userVoiceLibraryList } from '~/utils/businessApi'
import { userVoiceSample } from '~/utils/business/voice'
import './VoiceTimbrePickerModal.css'

const iconStartUrl = assetUrl(iconStartRaw)

export type VoiceTimbreItem = {
  id: string
  name: string
  gender: string
  ageLabel: string
  accent: string
  avatar: string
  /** 试听地址 */
  previewUrl: string
  /** 音色库记录ID，用于 TTS 接口 voiceLibraryId */
  voiceLibraryId?: number
  /** TTS 模型 ID（aid_ai_model.id） */
  voiceModelId?: number
  /** 厂商侧音色编码 */
  timbreCode?: string
  /** 服务商名称（用于 MiniMax 文本上限等判断） */
  providerName?: string
  modelCode?: string
}

export type VoiceTimbreConfirmPayload = {
  name: string
  avatarUrl: string
  id: string
  previewUrl: string
  voiceLibraryId?: number
  personalAudioAssetId?: string
  voiceModelId?: number
  timbreCode?: string
  providerName?: string
  modelCode?: string
}

export interface VoiceTimbrePickerModalProps {
  open: boolean
  initialVoiceName?: string
  initialVoiceId?: string
  allowPersonalVoices?: boolean
  showRoleVoiceHint?: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: (payload: VoiceTimbreConfirmPayload) => void
}

const GENDER_MAP: Record<string, string> = { female: 'Female', male: 'Male', neutral: 'Neutral' }
const AGE_MAP: Record<string, string> = {
  child: 'Child',
  teen: 'Teen',
  young: 'Young adult',
  adult: 'Adult',
  middle: 'Middle-aged',
  elderly: 'Elderly'
}

export function VoiceTimbrePickerModal({
  open,
  initialVoiceName,
  initialVoiceId,
  allowPersonalVoices = false,
  showRoleVoiceHint = false,
  onOpenChange,
  onConfirm
}: VoiceTimbrePickerModalProps) {
  /** 从接口加载的音色列表 */
  const [personalEditorTitle, setPersonalEditorTitle] = useState<string | null>(null)
  const [source, setSource] = useState<'platform' | 'personal'>('platform')
  const [allVoices, setAllVoices] = useState<VoiceTimbreItem[]>([])
  const [, setLoading] = useState(false)

  /** 使用 null + 打开时 key 递增，确保仅显示占位符「姓名/年龄/口音」 */
  const [filterName, setFilterName] = useState<string | null>(null)
  const [filterAge, setFilterAge] = useState<string | null>(null)
  const [filterAccent, setFilterAccent] = useState<string | null>(null)
  const [filterResetKey, setFilterResetKey] = useState(0)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [playingId, setPlayingIdState] = useState<string | null>(null)
  const playingIdRef = useRef<string | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  function setPlayingId(v: string | null) {
    playingIdRef.current = v
    setPlayingIdState(v)
  }

  async function loadVoices(): Promise<VoiceTimbreItem[]> {
    setLoading(true)
    try {
      const res = await userVoiceLibraryList({ pageNum: 1, pageSize: 100 })
      const voices = res.data.map((item: any) => ({
        id: String(item.id),
        name: item.voiceName || 'Untitled',
        gender: GENDER_MAP[item.gender] || item.gender || 'Unknown',
        ageLabel: AGE_MAP[item.ageRange] || item.ageRange || 'Unknown',
        accent:
          item.language === 'zh-CN'
            ? 'Mandarin'
            : item.language === 'en-US'
              ? 'English'
              : item.language === 'ja-JP'
                ? 'Japanese'
                : item.language || 'Mandarin',
        avatar: item.avatarUrl || `https://api.dicebear.com/7.x/avataaars/png?seed=${item.id}`,
        previewUrl: item.sampleUrl || '',
        voiceLibraryId: Number(item.id),
        voiceModelId: Number(item.modelId) > 0 ? Number(item.modelId) : undefined,
        timbreCode: String(item.voiceCode || '').trim() || undefined,
        providerName: String(item.providerName || item.provider || '').trim() || undefined,
        modelCode: String(item.modelCode || '').trim() || undefined
      }))
      setAllVoices(voices)
      return voices
    } catch {
      // 接口失败时列表为空
      return []
    } finally {
      setLoading(false)
    }
  }

  const nameOptions = [...new Set(allVoices.map((x) => x.name))].map((n) => ({
    value: n,
    label: n
  }))
  const ageOptions = [...new Set(allVoices.map((x) => x.ageLabel))].map((a) => ({
    value: a,
    label: a
  }))
  const accentOptions = [...new Set(allVoices.map((x) => x.accent))].map((x) => ({
    value: x,
    label: x
  }))

  const filteredVoices = allVoices.filter((v) => {
    if (filterName && v.name !== filterName) return false
    if (filterAge && v.ageLabel !== filterAge) return false
    if (filterAccent && v.accent !== filterAccent) return false
    return true
  })

  function stopAudio() {
    const a = audioRef.current
    if (a) {
      a.pause()
      a.src = ''
    }
    setPlayingId(null)
  }

  function confirmVoice(v: VoiceTimbreItem) {
    stopAudio()
    onConfirm({
      name: v.name,
      avatarUrl: v.avatar,
      id: v.id,
      previewUrl: v.previewUrl,
      voiceLibraryId: v.voiceLibraryId,
      voiceModelId: v.voiceModelId,
      timbreCode: v.timbreCode,
      providerName: v.providerName,
      modelCode: v.modelCode
    })
    onOpenChange(false)
  }

  function confirmPersonal(voice: PersonalVoiceAsset) {
    const id = String(voice.id)
    onConfirm({ name: voice.assetTitle, avatarUrl: voice.avatarUrl ?? '', id: 'personal:' + id,
      previewUrl: voice.audioUrl, personalAudioAssetId: id })
    onOpenChange(false)
  }

  async function onAvatarClick(v: VoiceTimbreItem) {
    const a = audioRef.current
    if (!a) return
    if (playingIdRef.current === v.id) {
      a.pause()
      setPlayingId(null)
      return
    }
    stopAudio()
    setPlayingId(v.id)
    if (!v.previewUrl && v.voiceLibraryId) {
      try {
        const url = await userVoiceSample(v.voiceLibraryId)
        setAllVoices((list) => list.map((item) => (item.id === v.id ? { ...item, previewUrl: url } : item)))
        v = { ...v, previewUrl: url }
      } catch (error: unknown) {
        // The request layer has already shown the server's reason.
        message.error((error as { msg?: string; message?: string })?.msg || (error as Error)?.message || 'Preview failed')
        setPlayingId(null)
        return
      }
      // Another voice was chosen or the picker closed while this one was being made.
      if (playingIdRef.current !== v.id) return
    }
    a.src = v.previewUrl
    a.play().catch(() => {
      message.warning('Preview failed to load; check the network or use a valid preview URL')
      setPlayingId(null)
    })
  }

  function onAudioEnded() {
    setPlayingId(null)
  }

  function onAudioPause() {
    if (audioRef.current && audioRef.current.ended) return
  }

  useEffect(() => {
    if (open) {
      setSource(allowPersonalVoices && initialVoiceId?.startsWith('personal:') ? 'personal' : 'platform')
      setFilterResetKey((k) => k + 1)
      setFilterName(null)
      setFilterAge(null)
      setFilterAccent(null)
      stopAudio()
      // 加载音色列表
      loadVoices().then((voices) => {
        const name = initialVoiceName?.trim()
        const found = name ? voices.find((x) => x.name === name) : null
        setSelectedId(found?.id ?? voices[0]?.id ?? null)
      })
    } else {
      setPersonalEditorTitle(null)
      stopAudio()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  function onCancel() {
    stopAudio()
    onOpenChange(false)
  }

  useEffect(() => {
    return () => stopAudio()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <AudioPickerModal
      open={open}
      title={personalEditorTitle ?? 'Voice character'}
      compact={Boolean(personalEditorTitle)}
      wrapClassName="voice-timbre-picker-wrap"
      className="voice-timbre-picker-modal"
      onCancel={onCancel}
    >
      {open && allowPersonalVoices && !personalEditorTitle && <HomeSegmented<'platform' | 'personal'>
        value={source}
        options={[{ value: 'platform', label: <span>Platform voices</span> }, { value: 'personal', label: <span>My voices</span> }]}
        onChange={value => { stopAudio(); setSource(value) }}
        ariaLabel="Voice source"
        className="voice-picker-source-tabs"
      />}
      {open && allowPersonalVoices && source === 'personal' ? (
        <PersonalVoiceLibrary selectedId={initialVoiceId?.startsWith('personal:') ? initialVoiceId.slice(9) : undefined}
          onEditorTitleChange={setPersonalEditorTitle} onSelect={confirmPersonal} />
      ) : <div>
        {showRoleVoiceHint ? (
          <p className="voice-picker-role-hint">
            Platform voices are used for text to speech. For local voice-over in A/V sync, the recording uploaded to the shot is used.
          </p>
        ) : null}
        <div className="voice-picker-filters">
          <Select
            key={`fn-${filterResetKey}`}
            value={filterName}
            onChange={(v) => setFilterName(v ?? null)}
            className="voice-picker-select"
            allowClear
            options={nameOptions}
            placeholder="Name"
            classNames={{ popup: { root: 'voice-picker-select-popup' } }}
          />
          <Select
            key={`fa-${filterResetKey}`}
            value={filterAge}
            onChange={(v) => setFilterAge(v ?? null)}
            className="voice-picker-select"
            allowClear
            options={ageOptions}
            placeholder="Age"
            classNames={{ popup: { root: 'voice-picker-select-popup' } }}
          />
          <Select
            key={`fac-${filterResetKey}`}
            value={filterAccent}
            onChange={(v) => setFilterAccent(v ?? null)}
            className="voice-picker-select"
            allowClear
            options={accentOptions}
            placeholder="Accent"
            classNames={{ popup: { root: 'voice-picker-select-popup' } }}
          />
        </div>

        <div className="voice-picker-list">
          {filteredVoices.map((v) => (
            <div
              key={v.id}
              className={`voice-card${selectedId === v.id ? ' is-selected' : ''}`}
            >
              <div
                className={`voice-card-avatar-wrap${playingId === v.id ? ' is-audio-playing' : ''}`}
                onClick={(e) => {
                  e.stopPropagation()
                  onAvatarClick(v)
                }}
              >
                <ShimmerImage
                  src={v.avatar}
                  alt={v.name}
                  imgClass="voice-card-avatar"
                  wrapperClass="voice-card-avatar-shimmer"
                  objectFit="cover"
                  revealDirection="fade"
                  minShimmerMs={280}
                />
                <div className="voice-card-avatar-mask" />
                {playingId === v.id ? (
                  <div className="voice-card-play-inner voice-card-pause">
                    <span className="voice-card-eq" aria-hidden="true">
                      <span className="eq-bar eq-bar-1" />
                      <span className="eq-bar eq-bar-2" />
                      <span className="eq-bar eq-bar-3" />
                    </span>
                  </div>
                ) : (
                  <div className="voice-card-play-inner">
                    <img
                      className="voice-card-play-icon"
                      src={iconStartUrl}
                      alt="Preview"
                      width={24}
                      height={24}
                    />
                  </div>
                )}
              </div>
              <div className="voice-card-text">
                <div className="voice-card-name">{v.name}</div>
                <div className="voice-card-tags">
                  {v.gender}/{v.ageLabel}
                </div>
              </div>
              <button
                type="button"
                className={`voice-card-select-btn${selectedId === v.id ? ' is-active' : ''}`}
                onClick={(e) => {
                  e.stopPropagation()
                  confirmVoice(v)
                }}
              >
                Select
              </button>
            </div>
          ))}
        </div>
      </div>}

      <audio ref={audioRef} className="voice-picker-audio" onEnded={onAudioEnded} onPause={onAudioPause} />
    </AudioPickerModal>
  )
}

export default VoiceTimbrePickerModal
