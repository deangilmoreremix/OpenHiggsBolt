'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Modal } from 'antd'
import { GALLERY_CARDS, type GalleryCard, type GalleryTemplate } from '@/config/examples/catalog'
import { useHomeShellCreateModal } from '@/hooks/useHomeShellCreateModal'
import { useUserStore } from '@/stores/user'
import { requestSignIn } from '@/utils/signIn'
import { ExampleViewer } from './ExamplesPanel'
import './ExampleGallery.css'

const TAGS = [...new Set(GALLERY_CARDS.flatMap((item) => item.genres))]

/**
 * The Example Gallery under the prompt input, as in the other studios (remix-new-editor
 * components/studios/ExampleGallery.js): chips, cards, View Prompt and Create This Style.
 */
export default function ExampleGallery() {
  const [tag, setTag] = useState('')
  const [sort, setSort] = useState<'default' | 'asc' | 'desc'>('default')
  const [viewing, setViewing] = useState<GalleryCard | null>(null)
  const [reading, setReading] = useState<GalleryCard | null>(null)
  const { openTemplateModal } = useHomeShellCreateModal()

  const shown = GALLERY_CARDS.filter((item) => !tag || item.genres.includes(tag as never))
  if (sort !== 'default') shown.sort((a, b) => a.title.localeCompare(b.title) * (sort === 'asc' ? 1 : -1))

  /** The existing Use This Template flow: the create window with the script, nothing generated. */
  function create(item: GalleryCard, template: Omit<GalleryTemplate, 'description'> = item.template) {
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
        <div className="eg-count">{GALLERY_CARDS.length} examples · <Link href="/examples">All examples</Link></div>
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
          <article key={item.id} className="eg-card" onClick={() => (item.example ? setViewing(item) : setReading(item))}>
            <button type="button" className="eg-media" aria-label={`Open ${item.title}`}>
              <span className="eg-badge">{item.genres[0]}</span>
              {item.poster ? (
                <img src={item.poster} alt="" loading="lazy" referrerPolicy="no-referrer" />
              ) : (
                <span className="eg-poster" data-genre={item.genres[0]} aria-hidden="true">
                  <span className="eg-poster-title">{item.title}</span>
                  <span className="eg-poster-label">Starter script</span>
                </span>
              )}
            </button>
            <div className="eg-body">
              <div className="eg-title-text">{item.title}</div>
              <div className="eg-author">{item.author}</div>
              <div className="eg-tags">
                {item.genres.map((genre) => <span key={genre} className="eg-tag">{genre.toLowerCase()}</span>)}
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
        <pre className="eg-prompt">{reading?.prompt}</pre>
      </Modal>
      <Modal open={Boolean(viewing)} onCancel={() => setViewing(null)} footer={null} title={viewing?.example?.project.title}
        width="min(960px, 94vw)" centered destroyOnHidden className="examples-modal">
        {viewing?.example ? (
          <ExampleViewer key={viewing.id} project={viewing.example.project} initialIndex={viewing.example.index}
            onUseTemplate={(template) => create(viewing, template)} />
        ) : null}
      </Modal>
    </section>
  )
}
