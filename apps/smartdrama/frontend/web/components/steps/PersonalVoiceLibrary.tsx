'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Alert, Button, Input, Pagination, Spin, Upload } from 'antd'
import { AudioOutlined, CheckOutlined, CloudUploadOutlined, EditOutlined, PauseCircleOutlined, PlayCircleOutlined, PlusOutlined } from '@ant-design/icons'
import { ShimmerImage } from '~/components/common/ShimmerImage'
import { listPersonalVoices, savePersonalVoice, type PersonalVoiceAsset } from '~/utils/business/personalVoice'
import { useAuthPublicConfig } from '~/hooks/useAuthPublicConfig'
import { checkFileAgainstUploadLimits, getUploadMaxSizeMb } from '~/utils/uploadLimitCheck'
import './PersonalVoiceLibrary.css'

const PAGE_SIZE = 12
const AVATAR_EXTENSIONS = ['jpg', 'jpeg', 'png']

function describeFileSize(file: File) {
  const kilobytes = file.size / 1024
  if (kilobytes < 1024) return Math.ceil(kilobytes) + ' KB'
  return (kilobytes / 1024).toFixed(1) + ' MB'
}

function Avatar({ src }: { src?: string }) {
  return (
    <div className="personal-voice-library__avatar" aria-hidden="true">
      {src ? <ShimmerImage src={src} alt="" objectFit="cover" /> : <AudioOutlined />}
    </div>
  )
}

function errorText(error: unknown, fallback: string) {
  const details = error as { message?: string; msg?: string }
  return details?.msg || details?.message || fallback
}

export function PersonalVoiceLibrary({ selectedId, onSelect, onEditorTitleChange }: {
  selectedId?: string
  onEditorTitleChange?: (title: string | null) => void
  onSelect: (voice: PersonalVoiceAsset) => void
}) {
  const { config } = useAuthPublicConfig()
  const uploadConfig = config?.upload
  const avatarLimits = AVATAR_EXTENSIONS.map(ext => getUploadMaxSizeMb(uploadConfig, ext))
  const avatarMaxMb = avatarLimits.every(limit => limit === avatarLimits[0]) ? avatarLimits[0] : null
  const avatarFormatHint = avatarMaxMb === null ? 'JPG / PNG' : `JPG / PNG · up to ${avatarMaxMb} MB`
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [items, setItems] = useState<PersonalVoiceAsset[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [editor, setEditor] = useState<{ voice?: PersonalVoiceAsset; name: string; recording?: File; avatar?: File; resetAvatar?: boolean } | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [playing, setPlaying] = useState<string>()
  const [previewError, setPreviewError] = useState('')
  const audioRef = useRef<HTMLAudioElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const isEditing = editor !== null

  useEffect(() => {
    if (isEditing) formRef.current?.focus({ preventScroll: true })
  }, [isEditing])

  const pickedAvatar = editor?.avatar
  const [avatarPreview, setAvatarPreview] = useState<string>()
  useEffect(() => {
    if (!pickedAvatar) {
      setAvatarPreview(undefined)
      return
    }
    const objectUrl = URL.createObjectURL(pickedAvatar)
    setAvatarPreview(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [pickedAvatar])
  const editorAvatar = pickedAvatar ? avatarPreview : editor?.resetAvatar ? undefined : editor?.voice?.avatarUrl


  useEffect(() => {
    let active = true
    setLoading(true)
    setListError('')
    listPersonalVoices(page, PAGE_SIZE).then(result => {
      if (!active) return
      setItems(result.items)
      setTotal(result.total)
    }).catch(error => {
      if (active) setListError(errorText(error, 'Failed to load voice list'))
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [page, revision])

  useEffect(() => {
    const audio = audioRef.current
    return () => audio?.pause()
  }, [])

  function stopPreview() {
    audioRef.current?.pause()
    setPlaying(undefined)
  }

  async function preview(voice: PersonalVoiceAsset) {
    const audio = audioRef.current
    if (!audio) return
    const id = String(voice.id)
    stopPreview()
    setPreviewError('')
    if (id === playing) return
    audio.src = voice.audioUrl
    setPlaying(id)
    try {
      await audio.play()
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setPlaying(current => current === id ? undefined : current)
      setPreviewError('Recording can\'t be played right now, please retry')
    }
  }

  function edit(voice?: PersonalVoiceAsset) {
    stopPreview()
    setFormError('')
    setEditor({ voice, name: voice?.assetTitle ?? '' })
    onEditorTitleChange?.(voice ? 'Edit voice' : 'Upload original recording')
  }

  function closeEditor() {
    setEditor(null)
    onEditorTitleChange?.(null)
  }

  function chooseFile(field: 'recording' | 'avatar', file: File) {
    const isRecording = field === 'recording'
    const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
    const allowed = isRecording ? ['mp3', 'wav'] : AVATAR_EXTENSIONS
    if (!file.name.includes('.') || !allowed.includes(extension) || !file.size || (isRecording && file.size > 32 * 1024 * 1024)) {
      setFormError(isRecording ? 'Choose an MP3 or WAV file up to 32 MB' : 'Choose a JPG or PNG image')
      return Upload.LIST_IGNORE
    }
    if (!isRecording) {
      const result = checkFileAgainstUploadLimits(file, uploadConfig)
      if (!result.ok) {
        setFormError(result.message)
        return Upload.LIST_IGNORE
      }
    }
    setFormError('')
    setEditor(current => current && { ...current, [field]: file })
    return Upload.LIST_IGNORE
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor || saving) return
    const name = editor.name.trim()
    if (!name || (!editor.voice && !editor.recording)) {
      setFormError(!name ? 'Enter a display name' : 'Choose the recording file')
      return
    }
    setSaving(true)
    setFormError('')
    try {
      await savePersonalVoice({
        id: editor.voice && String(editor.voice.id),
        name,
        file: editor.recording,
        avatar: editor.avatar,
        resetAvatar: Boolean(editor.voice?.avatarUrl && editor.resetAvatar && !editor.avatar)
      })
      if (!editor.voice) setPage(1)
      setRevision(current => current + 1)
      closeEditor()
    } catch (error) {
      setFormError(errorText(error, 'Failed to save voice'))
    } finally {
      setSaving(false)
    }
  }


  return (
    <section className="personal-voice-library" aria-label="My voices">
      {editor ? (
        <form ref={formRef} tabIndex={-1} className="personal-voice-library__form" onSubmit={submit}>
          {!onEditorTitleChange && <h3>{editor.voice ? 'Edit voice' : 'Upload original recording'}</h3>}
          <div className="personal-voice-library__fields">
            {!editor.voice && (
              <div className="personal-voice-library__field">
                <span>Recording file</span>
                <Upload.Dragger
                  className={`personal-voice-library__dropzone${editor.recording ? ' has-file' : ''}`}
                  accept=".mp3,.wav" maxCount={1} showUploadList={false} disabled={saving}
                  beforeUpload={file => chooseFile('recording', file)}
                >
                  {editor.recording ? (
                    <div className="personal-voice-library__file-row">
                      <span className="personal-voice-library__file-icon" aria-hidden="true"><AudioOutlined /></span>
                      <div className="personal-voice-library__file-copy">
                        <strong title={editor.recording.name}>{editor.recording.name}</strong>
                        <small>{describeFileSize(editor.recording)}</small>
                      </div>
                      <span className="personal-voice-library__replace">Change file</span>
                    </div>
                  ) : (
                    <div className="personal-voice-library__dropzone-prompt">
                      <CloudUploadOutlined aria-hidden="true" />
                      <strong>Choose recording</strong>
                      <small>Or drag it here · MP3 / WAV · up to 32 MB</small>
                    </div>
                  )}
                </Upload.Dragger>
              </div>
            )}
            <label className="personal-voice-library__field">
              <span>Display name</span>
              <Input aria-required="true" disabled={saving} value={editor.name} maxLength={128}
                placeholder="e.g. character narration"
                onChange={event => setEditor({ ...editor, name: event.target.value })} />
            </label>
            <div className="personal-voice-library__avatar-field">
              <Avatar src={editorAvatar} />
              <div className="personal-voice-library__avatar-copy">
                <span>Avatar <small>Optional</small></span>
                {editor.avatar ? (
                  <small className="personal-voice-library__avatar-name" title={editor.avatar.name}>{editor.avatar.name}</small>
                ) : <small>{avatarFormatHint}</small>}
              </div>
              <div className="personal-voice-library__avatar-actions">
                <Upload accept=".jpg,.jpeg,.png" maxCount={1} showUploadList={false} disabled={saving}
                  beforeUpload={file => chooseFile('avatar', file)}>
                  <Button size="small">{editorAvatar ? 'Change avatar' : 'Upload avatar'}</Button>
                </Upload>
                {editorAvatar && <Button type="text" size="small" className="personal-voice-library__reset" disabled={saving}
                  onClick={() => setEditor({ ...editor, avatar: undefined, resetAvatar: true })}>Restore default avatar</Button>}
              </div>
            </div>
          </div>
          {formError && <Alert type="error" showIcon message={formError} />}
          <footer className="personal-voice-library__form-actions">
            <Button autoInsertSpace={false} onClick={closeEditor} disabled={saving}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={saving}>Save voice</Button>
          </footer>
        </form>
      ) : listError ? (
        <Alert type="error" showIcon message={listError} action={
          <Button type="link" onClick={() => setRevision(current => current + 1)}>Retry</Button>
        } />
      ) : loading ? (
        <div className="personal-voice-library__empty" role="status">
          <Spin size="small" />
          <span>Loading voices…</span>
        </div>
      ) : items.length ? (
        <>
          <div className="personal-voice-library__header">
            <p>These recordings can be used across projects in workflow and canvas.</p>
            <Button icon={<PlusOutlined />} onClick={() => edit()}>Upload recording</Button>
          </div>
          {previewError && <Alert type="warning" showIcon message={previewError} />}
          <ul className="personal-voice-library__list">
            {items.map(voice => {
              const id = String(voice.id)
              const seconds = Math.ceil(voice.durationMs / 1000)
              const active = id === selectedId
              const isPlaying = id === playing
              return (
                <li key={id} className={active ? 'is-selected' : undefined}>
                  <Avatar src={voice.avatarUrl} />
                  <div className="personal-voice-library__identity">
                    <strong title={voice.assetTitle}>{voice.assetTitle}</strong>
                    <small>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</small>
                  </div>
                  <div className="personal-voice-library__actions">
                    <Button type="text" title={isPlaying ? 'Pause' : 'Preview'}
                      aria-label={(isPlaying ? 'Pause ' : 'Preview ') + voice.assetTitle}
                      icon={isPlaying ? <PauseCircleOutlined /> : <PlayCircleOutlined />}
                      onClick={() => void preview(voice)} />
                    <Button type="text" title="Edit voice" aria-label={'Edit ' + voice.assetTitle}
                      icon={<EditOutlined />} onClick={() => edit(voice)} />
                    <Button className="personal-voice-library__select" size="small" autoInsertSpace={false}
                      icon={active ? <CheckOutlined /> : undefined}
                      onClick={() => { stopPreview(); onSelect(voice) }}>{active ? 'Selected' : 'Use'}</Button>
                  </div>
                </li>
              )
            })}
          </ul>
          {total > PAGE_SIZE && <Pagination size="small" current={page} pageSize={PAGE_SIZE} total={total}
            showSizeChanger={false} onChange={value => { stopPreview(); setPage(value) }} />}
        </>
      ) : (
        <div className="personal-voice-library__empty">
          <span className="personal-voice-library__empty-icon" aria-hidden="true"><AudioOutlined /></span>
          <div className="personal-voice-library__empty-copy">
            <strong>No personal voices yet</strong>
            <p>Upload an original recording to use across projects in workflow and canvas.</p>
          </div>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => edit()}>Upload recording</Button>
        </div>
      )}
      <audio ref={audioRef} onEnded={() => setPlaying(undefined)} preload="none" hidden />
    </section>
  )
}
