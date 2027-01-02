'use client'

import { useRef, useState } from 'react'
import { Modal } from 'antd'
import { EXAMPLE_PROJECTS, GALLERY_CARDS, type ExampleProject, type GalleryTemplate } from '@/config/examples/catalog'
import { useHomeShellCreateModal } from '@/hooks/useHomeShellCreateModal'
import { useUserStore } from '@/stores/user'
import { requestSignIn } from '@/utils/signIn'
import './ExamplesPanel.css'

const STARTERS = GALLERY_CARDS.filter((card) => !card.example)
const GENRES = [...new Set([...EXAMPLE_PROJECTS, ...STARTERS].flatMap((item) => item.genres as string[]))].sort()

function ExampleCard({ project, onOpen }: { project: ExampleProject; onOpen: () => void }) {
  const [previewing, setPreviewing] = useState(false)
  const first = project.episodes[0]
  const count = project.episodes.filter((episode) => episode.media.type === 'youtube').length || project.episodes.length - 1

  return (
    <article className="examples-card">
      <button
        type="button"
        className="examples-card__media"
        aria-label={`Play ${project.title}`}
        onClick={onOpen}
        onMouseEnter={() => setPreviewing(true)}
        onMouseLeave={() => setPreviewing(false)}
        onFocus={() => setPreviewing(true)}
        onBlur={() => setPreviewing(false)}
      >
        <img src={first.poster} alt="" loading="lazy" referrerPolicy="no-referrer" />
        {previewing && first.media.type === 'file' ? (
          <video src={first.media.src} muted autoPlay loop playsInline data-testid="example-preview" />
        ) : null}
        <span className="examples-card__play" aria-hidden="true">▶</span>
      </button>
      <div className="examples-card__body">
        <h2>{project.title}</h2>
        <p className="examples-card__meta">
          {project.genres.join(' · ')} · {count} {project.episodeNoun.toLowerCase()}s · 9:16
        </p>
        <p>{project.summary}</p>
        <p className="examples-card__meta">By {project.creator}</p>
        <p className="examples-card__meta">
          <a href={project.sourceUrl} target="_blank" rel="noopener noreferrer">{project.sourceLabel}</a>
          {' · '}
          <a href={project.licence.url} target="_blank" rel="noopener noreferrer">{project.licence.name}</a>
        </p>
      </div>
    </article>
  )
}

export function ExampleViewer({ project, initialIndex = 0, onUseTemplate }: {
  project: ExampleProject
  initialIndex?: number
  onUseTemplate: (template: { title: string; script: string }) => void
}) {
  const [index, setIndex] = useState(initialIndex)
  /** YouTube is contacted only after the visitor presses play. */
  const [started, setStarted] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const episode = project.episodes[index]
  // The full film is entry 0 of a scene project, so scene numbers start after it.
  const numberOf = (i: number) => (project.episodeNoun === 'Episode' ? i + 1 : i)
  const label = (i: number) => (numberOf(i) ? `${numberOf(i)}. ${project.episodes[i].title}` : project.episodes[i].title)
  const template = episode.template ?? project.episodes[0].template
  const documents = episode.documents ?? project.episodes[0].documents ?? []

  return (
    <div className="examples-viewer">
      <div className="examples-viewer__player">
        <div className="examples-viewer__stage" ref={stage}>
          {episode.media.type === 'file' ? (
            <video key={episode.media.src} src={episode.media.src} poster={episode.poster} controls autoPlay playsInline />
          ) : started ? (
            <iframe
              key={episode.media.id}
              src={`https://www.youtube-nocookie.com/embed/${episode.media.id}?autoplay=1&playsinline=1&rel=0`}
              title={episode.title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : (
            <button type="button" className="examples-viewer__start" onClick={() => setStarted(true)}>
              <img src={episode.poster} alt="" referrerPolicy="no-referrer" />
              <span>▶ Play from YouTube</span>
            </button>
          )}
        </div>
        <div className="examples-viewer__controls">
          <button type="button" disabled={index === 0} onClick={() => setIndex(index - 1)}>Previous</button>
          <button type="button" onClick={() => void stage.current?.requestFullscreen?.()}>Fullscreen</button>
          <button type="button" disabled={index === project.episodes.length - 1} onClick={() => setIndex(index + 1)}>Next</button>
        </div>
      </div>

      <div className="examples-viewer__info">
        <p className="examples-viewer__notice">Made by {project.creator}, not generated with SmartDrama.</p>
        <nav className="examples-viewer__episodes" aria-label={`${project.episodeNoun}s`}>
          {project.episodes.map((item, i) => (
            <button key={item.title} type="button" aria-current={i === index} onClick={() => setIndex(i)}>
              {label(i)}
            </button>
          ))}
        </nav>
        {template ? (
          <div>
            <button type="button" className="examples-viewer__use" onClick={() => onUseTemplate(template)}>
              Use This Template
            </button>
            <p className="examples-card__meta">
              Makes a new project with this script, credit included. Nothing is generated and no credits are used.
            </p>
          </div>
        ) : null}
        {documents.map((document) => (
          <details key={`${index}-${document.label}`}>
            <summary>{document.label}</summary>
            <pre>{document.text}</pre>
          </details>
        ))}
        <dl>
          <dt>Credit</dt>
          <dd>{project.credit}</dd>
          <dt>Licence</dt>
          <dd><a href={project.licence.url} target="_blank" rel="noopener noreferrer">{project.licence.name}</a></dd>
          <dt>Source</dt>
          <dd>
            <a href={project.sourceUrl} target="_blank" rel="noopener noreferrer">{project.sourceLabel}</a>
            {episode.media.type === 'youtube' ? (
              <>
                {' · '}
                <a href={`https://youtube.com/shorts/${episode.media.id}`} target="_blank" rel="noopener noreferrer">
                  Watch on YouTube
                </a>
              </>
            ) : null}
          </dd>
          <dt>Changes</dt>
          <dd>{project.changes}</dd>
        </dl>
        {project.notice ? (
          <details>
            <summary>MIT licence notice</summary>
            <pre>{project.notice}</pre>
          </details>
        ) : null}
      </div>
    </div>
  )
}

export default function ExamplesPanel() {
  const [genre, setGenre] = useState<string>('')
  const [open, setOpen] = useState<ExampleProject | null>(null)
  const { openTemplateModal } = useHomeShellCreateModal()
  const shown = EXAMPLE_PROJECTS.filter((project) => !genre || project.genres.includes(genre as never))
  const starters = STARTERS.filter((card) => !genre || card.genres.includes(genre as never))

  function startFromTemplate(template: GalleryTemplate) {
    if (!useUserStore.getState().token) {
      requestSignIn({ redirect: '/examples' })
      return
    }
    setOpen(null)
    openTemplateModal(template)
  }

  return (
    <div className="examples-page">
      <header>
        <h1>Examples</h1>
        <p>
          Micro-dramas made by other creators, shared here for inspiration. They were not generated with SmartDrama.
          Watching them uses no credits.
        </p>
      </header>
      <div className="examples-filters" role="group" aria-label="Genre">
        {['', ...GENRES].map((item) => (
          <button key={item || 'all'} type="button" aria-pressed={genre === item} onClick={() => setGenre(item)}>
            {item || 'All'}
          </button>
        ))}
      </div>
      <div className="examples-grid">
        {shown.map((project) => (
          <ExampleCard key={project.id} project={project} onOpen={() => setOpen(project)} />
        ))}
      </div>
      {starters.length ? (
        <section aria-labelledby="examples-starters" className="examples-starters">
          <h2 id="examples-starters">Starter scripts</h2>
          <p className="examples-card__meta">Written for SmartDrama. They have no example video and nothing has been generated from them.</p>
          <ul>
            {starters.map((card) => (
              <li key={card.id} className="examples-card">
                <div className="examples-card__body">
                  <h3>{card.title}</h3>
                  <p className="examples-card__meta">{card.genres.join(' · ')}</p>
                  <details>
                    <summary>View script</summary>
                    <pre>{card.prompt}</pre>
                  </details>
                  <button type="button" className="examples-starters__use" onClick={() => startFromTemplate(card.template)}>
                    Use This Template
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <Modal
        open={Boolean(open)}
        onCancel={() => setOpen(null)}
        footer={null}
        title={open?.title}
        width="min(960px, 94vw)"
        centered
        destroyOnHidden
        className="examples-modal"
      >
        {open ? <ExampleViewer key={open.id} project={open} onUseTemplate={(template) => startFromTemplate({ ...template, description: open.projectDescription })} /> : null}
      </Modal>
    </div>
  )
}
