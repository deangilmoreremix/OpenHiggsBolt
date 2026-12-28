import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'

export function StudioComposerReferenceMentionButton({ title, onInsert }: {
  title: string
  onInsert: () => void
}) {
  return (
    <StudioCanvasTooltip title="Insert text reference" placement="bottom" anchorToChild trigger={['hover', 'focus']}>
      <button
        type="button"
        className="studio-composer-reference-mention nodrag nopan"
        aria-label={`Reference in prompt: ${title}`}
        onPointerDown={(event) => event.stopPropagation()}
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => {
          event.stopPropagation()
          onInsert()
        }}
        onDoubleClick={(event) => event.stopPropagation()}
      >
        @
      </button>
    </StudioCanvasTooltip>
  )
}
