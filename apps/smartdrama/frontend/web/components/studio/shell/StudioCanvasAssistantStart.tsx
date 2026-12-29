'use client'

import { ArrowRightOutlined } from '@ant-design/icons'
import { StudioIconGlyph } from '@/components/studio/theme/StudioIconGlyph'
import type { ReactNode } from 'react'
import type { AssistantMode, AssistantModule } from '@/types/assistant-api'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'
import { StudioCanvasEmptyOrbAnchor } from './StudioCanvasEmptyOrb'
import './studio-canvas-assistant-start.css'

type StartAction = {
  id: string
  title: string
  description: string
  icon: ReactNode
} & ({ kind: 'prompt'; prompt: string } | { kind: 'skill' | 'upload' | 'library' })

const STARTS: Record<'UNIVERSAL' | AssistantMode, { label: string; title: string; description: string; actions: StartAction[] }> = {
  UNIVERSAL: {
    label: 'All-round assistant', title: 'Start from an idea', description: 'Share your idea, or explore with assets.',
    actions: [
      { id: 'skill', kind: 'skill', title: 'Start with a Skill', description: 'Use proven methods to support your idea', icon: <StudioIconGlyph name="skill" /> },
      { id: 'idea', kind: 'prompt', title: 'Help me shape ideas', description: 'Clarify goals and find the next direction', icon: <StudioIconGlyph name="idea" />, prompt: 'Help me sort out the creative idea below. Discuss goals and direction first, and ask me for anything missing.\n\nMy idea: ' },
      { id: 'upload', kind: 'upload', title: 'Add references', description: 'Upload text, images or video into the chat', icon: <StudioIconGlyph name="upload" /> },
      { id: 'summary', kind: 'prompt', title: 'Summarize source points', description: 'Distill story, characters and what to keep', icon: <StudioIconGlyph name="summary" />, prompt: 'Please organize the source text I provide or reference: extract story points, character relationships and key information, and start with a written analysis.\n\nNotes or source: ' }
    ]
  },
  CRAFT: {
    label: 'Original writing', title: 'Write act one', description: 'From inspiration to outline, write the story clearly.',
    actions: [
      { id: 'idea', kind: 'prompt', title: 'Build a story from one line', description: 'Develop hero, goal and core conflict', icon: <StudioIconGlyph name="idea" />, prompt: 'Please develop an original story from the line below. Discuss the protagonist, goal and core conflict first, and ask me for anything missing.\n\nStory idea: ' },
      { id: 'outline', kind: 'prompt', title: 'Outline the story', description: 'Link opening, turn and ending', icon: <StudioIconGlyph name="outline" />, prompt: 'Help me write a story outline covering the opening, main turns and ending. Confirm the essential requirements first.\n\nStory idea and requirements: ' },
      { id: 'characters', kind: 'prompt', title: 'Design characters and world', description: 'Define motives, relationships and rules', icon: <StudioIconGlyph name="characters" />, prompt: 'Help me design the characters and world of an original story, focusing on motives, relationships and story rules.\n\nBackground and ideas: ' },
      { id: 'scene', kind: 'prompt', title: 'Write a scene', description: 'Show the story through setting, action and dialogue', icon: <StudioIconGlyph name="scene" />, prompt: 'Please write an original script scene from the requirements below, with setting, action and dialogue, asking me first if needed.\n\nScene idea and requirements: ' }
    ]
  },
  ADAPT: {
    label: 'Edit / adapt', title: 'Give the story a new voice', description: 'Bring the source, keep what you like and polish together.',
    actions: [
      { id: 'upload', kind: 'upload', title: 'Import story source', description: 'TXT, MD, DOCX and PDF', icon: <StudioIconGlyph name="upload" /> },
      { id: 'library', kind: 'library', title: 'Choose source from library', description: 'Reference canvas or existing story assets', icon: <StudioIconGlyph name="library" /> },
      { id: 'polish', kind: 'prompt', title: 'Polish text and dialogue', description: 'Keep the meaning, adjust wording and voice', icon: <StudioIconGlyph name="polish" />, prompt: 'Please polish the source text and dialogue I provide or reference, keeping meaning, characters and plot facts, confirming tone first if needed.\n\nPolish requirements or source: ' },
      { id: 'rewrite', kind: 'prompt', title: 'Adjust length and tone', description: 'Condense, expand or rewrite as you ask', icon: <StudioIconGlyph name="rewrite" />, prompt: 'Please condense, expand or rewrite the source I provide or reference, confirming target length and what to keep first.\n\nRequirements or source: ' }
    ]
  }
}

export function StudioCanvasAssistantStart({ moduleCode, mode, onPrompt, onSkill, onUpload, onLibrary, disabledReason, attachmentDisabledReason, skillDisabledReason }: {
  moduleCode: AssistantModule; mode: AssistantMode
  onPrompt: (prompt: string) => void; onSkill: () => void; onUpload: () => void; onLibrary: () => void
  disabledReason?: string; attachmentDisabledReason?: string; skillDisabledReason?: string
}) {
  const key = moduleCode === 'UNIVERSAL' ? moduleCode : mode
  const start = STARTS[key]
  return <section className="canvas-assistant-start" aria-label={`${start.label} starter`}>
    <div className="canvas-assistant-start__intro">
      <StudioCanvasEmptyOrbAnchor />
      <span className="canvas-assistant-start__mode">{start.label}</span>
      <h2>{start.title}</h2>
      <p>{start.description}</p>
    </div>
    <div className="canvas-assistant-start__actions" aria-label="Quick actions">
      {start.actions.map((action) => {
        const reason = disabledReason || (action.kind === 'skill' ? skillDisabledReason : action.kind === 'upload' || action.kind === 'library' ? attachmentDisabledReason : undefined)
        const activate = () => {
          if (reason) return
          if (action.kind === 'prompt') onPrompt(action.prompt)
          else if (action.kind === 'skill') onSkill()
          else if (action.kind === 'upload') onUpload()
          else onLibrary()
        }
        return <StudioCanvasTooltip key={action.id} title={reason || `${action.description}${action.kind === 'prompt' ? '; fills the request, edit then send' : ''}`}>
          <button type="button" className="canvas-assistant-start__action" disabled={Boolean(reason)} onClick={activate}>
            <span className="canvas-assistant-start__icon" aria-hidden>{action.icon}</span>
            <span className="canvas-assistant-start__copy">{action.title}</span>
            <ArrowRightOutlined className="canvas-assistant-start__arrow" aria-hidden />
          </button>
        </StudioCanvasTooltip>
      })}
    </div>
  </section>
}
