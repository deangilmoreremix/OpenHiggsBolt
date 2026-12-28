'use client'

import { FormOutlined } from '@ant-design/icons'
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { StudioCanvasTooltip } from './StudioCanvasTooltip'

export function StudioInlineNodeTitle({
  title,
  displayTitle = title,
  editable = false,
  disabledReason,
  className = '',
  onActivate,
  onCommit
}: {
  title: string
  displayTitle?: string
  editable?: boolean
  disabledReason?: string
  className?: string
  onActivate?: () => void
  onCommit?: (title: string) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(title)

  useEffect(() => {
    if (!editing) return
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [editing])

  const startEditing = (event: MouseEvent<HTMLElement>) => {
    if (!editable) return
    event.preventDefault()
    event.stopPropagation()
    setDraft(title)
    setEditing(true)
  }

  const commit = () => {
    if (!editing) return
    const next = draft.trim().slice(0, 100)
    setEditing(false)
    setDraft(next || title)
    if (editable && next && next !== title) onCommit?.(next)
  }

  return (
    <span className={`studio-inline-node-title${editing ? ' is-editing' : ''}${className ? ` ${className}` : ''}`}>
      {editing && editable ? (
        <input
          ref={inputRef}
          className="studio-inline-node-title__input nodrag nowheel"
          value={draft}
          maxLength={100}
          aria-label="Node title"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            event.stopPropagation()
            if (event.key === 'Enter') event.currentTarget.blur()
            if (event.key === 'Escape') {
              setDraft(title)
              setEditing(false)
            }
          }}
        />
      ) : (
        <>
          {displayTitle ? (
            <StudioCanvasTooltip title={disabledReason ?? (editable ? `${title} (double-click to rename)` : title)}>
            <button
              type="button"
              className="studio-inline-node-title__display nodrag"
              aria-label={onActivate ? `Open ${title} actions` : title}
              onClick={(event) => {
                event.stopPropagation()
                if (onActivate) onActivate()
                else if (editable) startEditing(event)
              }}
              onDoubleClick={startEditing}
            >
              <strong>{displayTitle}</strong>
            </button>
            </StudioCanvasTooltip>
          ) : null}
          {editable ? (
            <StudioCanvasTooltip title="Edit node title">
            <button
              type="button"
              className="studio-inline-node-title__edit nodrag"
              aria-label={`Edit node title: ${title}`}
              onClick={startEditing}
              onPointerDown={(event) => event.stopPropagation()}
            >
              <FormOutlined />
            </button>
            </StudioCanvasTooltip>
          ) : null}
        </>
      )}
    </span>
  )
}
