'use client'

import { useEffect,useRef,useState,type CSSProperties } from 'react'
import './AidHoverLogo.css'

/** SmartDrama 线稿 logo：入场与 hover / 定时重播时按笔画顺序描边绘制（pathLength 归一化 dash 动画） */
const LOGO_PARTS = [
  {
    id: 'screen',
    d: 'M15 11H41C45.42 11 49 14.58 49 19V37C49 41.42 45.42 45 41 45H15C10.58 45 7 41.42 7 37V19C7 14.58 10.58 11 15 11ZM15 15C12.79 15 11 16.79 11 19V37C11 39.21 12.79 41 15 41H41C43.21 41 45 39.21 45 37V19C45 16.79 43.21 15 41 15H15Z',
    delayMs: 0
  },
  {
    id: 'play',
    d: 'M23 20L37 28L23 36Z',
    delayMs: 300
  }
] as const

const DRAW_DURATION_MS = 680
const HOVER_DRAW_DURATION_MS = 400
const PERIODIC_INTERVAL_MS = 10_000
const STAGGER_END_MS = LOGO_PARTS[LOGO_PARTS.length - 1].delayMs
const INTRO_TOTAL_MS = STAGGER_END_MS + DRAW_DURATION_MS + 80
const HOVER_TOTAL_MS = STAGGER_END_MS + HOVER_DRAW_DURATION_MS + 60

type DrawMode = 'intro' | 'hover'

interface AidHoverLogoProps {
  alt?: string
  className?: string
}

export default function AidHoverLogo({ alt = 'SmartDrama', className }: AidHoverLogoProps) {
  const [isDrawing, setIsDrawing] = useState(false)
  const [isComplete, setIsComplete] = useState(false)
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false)
  const [drawMode, setDrawMode] = useState<DrawMode>('intro')
  const [drawCycle, setDrawCycle] = useState(0)

  // 逻辑判断用镜像 ref，避免 interval / timeout 闭包读到过期 state
  const reducedRef = useRef(false)
  const introFinishedRef = useRef(false)
  const isDrawingRef = useRef(false)
  const drawModeRef = useRef<DrawMode>('intro')
  const hoverCooldownRef = useRef(false)
  const completeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const periodicTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  function clearCompleteTimer() {
    if (completeTimerRef.current) {
      clearTimeout(completeTimerRef.current)
      completeTimerRef.current = null
    }
  }

  function clearPeriodicTimer() {
    if (periodicTimerRef.current) {
      clearInterval(periodicTimerRef.current)
      periodicTimerRef.current = null
    }
  }

  function finishDraw(totalMs: number) {
    clearCompleteTimer()
    const mode = drawModeRef.current
    completeTimerRef.current = setTimeout(() => {
      isDrawingRef.current = false
      setIsDrawing(false)
      setIsComplete(true)
      introFinishedRef.current = true
      completeTimerRef.current = null

      if (mode === 'intro') {
        startPeriodicDraw()
      }
    }, totalMs)
  }

  function playDraw(mode: DrawMode) {
    if (reducedRef.current) {
      setIsComplete(true)
      introFinishedRef.current = true
      return
    }

    drawModeRef.current = mode
    setDrawMode(mode)
    setDrawCycle((c) => c + 1)
    isDrawingRef.current = false
    setIsDrawing(false)
    setIsComplete(false)

    requestAnimationFrame(() => {
      isDrawingRef.current = true
      setIsDrawing(true)
      finishDraw(mode === 'intro' ? INTRO_TOTAL_MS : HOVER_TOTAL_MS)
    })
  }

  function triggerReplayDraw() {
    if (reducedRef.current) return
    if (!introFinishedRef.current) return
    if (isDrawingRef.current) return
    if (hoverCooldownRef.current) return

    hoverCooldownRef.current = true
    playDraw('hover')
    window.setTimeout(() => {
      hoverCooldownRef.current = false
    }, HOVER_TOTAL_MS)
  }

  function startPeriodicDraw() {
    clearPeriodicTimer()
    periodicTimerRef.current = setInterval(triggerReplayDraw, PERIODIC_INTERVAL_MS)
  }

  function onPointerEnter() {
    triggerReplayDraw()
  }

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    reducedRef.current = reduced
    setPrefersReducedMotion(reduced)

    if (reduced) {
      setIsComplete(true)
      introFinishedRef.current = true
    } else {
      playDraw('intro')
    }

    return () => {
      clearCompleteTimer()
      clearPeriodicTimer()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const groupClass = [
    'aid-hover-logo__group',
    isDrawing ? 'is-drawing' : '',
    isComplete ? 'is-complete' : '',
    prefersReducedMotion ? 'is-reduced' : '',
    drawMode === 'hover' ? 'is-hover-draw' : ''
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <span
      className={className ? `aid-hover-logo ${className}` : 'aid-hover-logo'}
      role="img"
      aria-label={alt}
      onMouseEnter={onPointerEnter}
      onFocus={onPointerEnter}
    >
      <svg
        className="aid-hover-logo__svg"
        viewBox="0 0 56 56"
        width="56"
        height="56"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <g className={groupClass}>
          {LOGO_PARTS.map((part) => (
            <path
              id={part.id}
              key={`${part.id}-${drawCycle}`}
              className="aid-hover-logo__path"
              d={part.d}
              pathLength={1}
              style={{ '--draw-delay': `${part.delayMs}ms` } as CSSProperties}
            />
          ))}
        </g>
      </svg>
    </span>
  )
}
