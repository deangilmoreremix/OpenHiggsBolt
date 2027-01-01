'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Modal } from 'antd'
import { EXAMPLE_TEMPLATES, type ExampleTemplate } from '@/config/examples/catalog'
import { useHomeShellCreateModal } from '@/hooks/useHomeShellCreateModal'
import { useUserStore } from '@/stores/user'
import { requestSignIn } from '@/utils/signIn'
import { ExampleViewer } from './ExamplesPanel'
import './ExampleGallery.css'

const TAGS = [...new Set(EXAMPLE_TEMPLATES.flatMap((item) => item.project.genres))]

/**
 * The Example Gallery under the prompt input, as in the other studios (remix-new-editor
 * components/studios/ExampleGallery.js): chips, cards, View Prompt and Create This Style.
 */
export default function ExampleGallery() {
  const [tag, setTag] = useState('')
  const [sort, setSort] = useState<'default' | 'asc' | 'desc'>('default')
  const [viewing, setViewing] = useState<ExampleTemplate | null>(null)
  const [reading, setReading] = useState<ExampleTemplate | null>(null)
  const { openTemplateModal } = useHomeShellCreateModal()

  const shown = EXAMPLE_TEMPLATES.filter((item) => !tag || item.project.genres.includes(tag as never))
  if (sort !== 'default') shown.sort((a, b) => a.title.localeCompare(b.title) * (sort === 'asc' ? 1 : -1))

  /** The existing Use This Template flow: the create window with the script, nothing generated. */
  function create(item: ExampleTemplate, template: { title: string; script: string } = item.template) {
    setReading(null)
    if (!useUserStore.getState().token) {
      requestSignIn({ redirect: '/' })
      return
    }
    setViewing(null)
    openTemplateModal({ ...template, description: item.template.description })
  }

  return (
    <section className="eg-section" aria-labelledby="eg-title">
      <div className="eg-header">
        <div>
          <h2 id="eg-title" className="eg-title">Example Gallery</h2>
          <p className="eg-subtitle">Click any card to view the prompt or create in this style</p>
        </div>
        <div className="eg-count">{EXAMPLE_TEMPLATES.length} examples · <Link href="/examples">All examples</Link></div>
      </div>
      <label className="eg-sort-bar">
        Sort by:
        <select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}>
          <option value="default">Default</option>
          <option value="asc">Title A-Z</option>
          <option value="desc">Title Z-A</option>
        </select>
      </label>
      <div className="eg-filters" role="group" aria-label="Genre">
        {['', ...TAGS].map((item) => (
          <button key={item || 'all'} type="button" className="eg-filter-chip" aria-pressed={tag === item} onClick={() => setTag(item)}>
            {item ? item.toLowerCase() : 'All'}
          </button>
        ))}
      </div>
      <div className="eg-grid">
        {shown.map((item) => (
          <article key={item.id} className="eg-card" onClick={() => setViewing(item)}>
            <button type="button" className="eg-media" aria-label={`Open ${item.title}`}>
              <span className="eg-badge">{item.project.genres[0]}</span>
              <img src={item.poster} alt="" loading="lazy" referrerPolicy="no-referrer" />
            </button>
            <div className="eg-body">
              <div className="eg-title-text">{item.title}</div>
              <div className="eg-author">{item.project.creator} · {item.project.licence.name}</div>
              <div className="eg-tags">
                {item.project.genres.map((genre) => <span key={genre} className="eg-tag">{genre.toLowerCase()}</span>)}
              </div>
              <div className="eg-actions" onClick={(event) => event.stopPropagation()}>
                <button type="button" className="eg-btn" onClick={() => setReading(item)}>View Prompt</button>
                <button type="button" className="eg-btn eg-btn-create" onClick={() => create(item)}>Create This Style</button>
              </div>
            </div>
          </article>
        ))}
      </div>

      <Modal open={Boolean(reading)} onCancel={() => setReading(null)} title={reading?.title} centered width="min(640px, 94vw)"
        okText="Create This Style" cancelText="Close" onOk={() => reading && create(reading)} destroyOnHidden>
        <pre className="eg-prompt">{reading?.template.script}</pre>
      </Modal>
      <Modal open={Boolean(viewing)} onCancel={() => setViewing(null)} footer={null} title={viewing?.project.title}
        width="min(960px, 94vw)" centered destroyOnHidden className="examples-modal">
        {viewing ? (
          <ExampleViewer key={viewing.id} project={viewing.project} initialIndex={viewing.index}
            onUseTemplate={(template) => create(viewing, template)} />
        ) : null}
      </Modal>
    </section>
  )
}
