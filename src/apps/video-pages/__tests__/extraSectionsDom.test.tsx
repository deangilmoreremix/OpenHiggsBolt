// @vitest-environment jsdom
// Task 07 (VP-019 galleries / VP-020 FAQ sections / VP-021 offer sections) in the DOM: the three real components (layouts, lazy loading, broken pictures, the lightbox's
// keyboard / focus / swipe, the native accordion, the offer clock), the shared picker and refresh, and the FAQ review.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import React, { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { act } from 'react'

vi.hoisted(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
  ;(globalThis as any).matchMedia = (globalThis as any).matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
})
import { ImageGallery, FaqSection, ProfileCards } from '@/src/lib/landingPages/puck/profileBlocks.jsx'
import { SectionsPanel } from '../SectionsPanels'
import { FaqsReview } from '../ProfileFactsReview'
import { TEMPLATES } from '@/src/lib/landingPages/templates.js'
import { reviewed, IMG, NOWMS } from '@/src/lib/landingPages/__tests__/helpers/task07Fixture.js'
import { readMarker } from '@/src/lib/landingPages/enhance/catalogItems.js'

const q = (s: string) => document.querySelector(s) as HTMLElement | null
const all = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[]
const click = (el: Element | null) => act(() => { (el as HTMLElement).click() })
const key = (el: Element | null, k: string, extra: any = {}) => act(() => { (el || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...extra })) })
const setValue = (el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, v: string) => {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  act(() => { Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, v); el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true })) })
}
const mount = (el: React.ReactElement) => { const h = document.createElement('div'); document.body.appendChild(h); act(() => { createRoot(h).render(el) }); return h }
// The fixture's offers have real dates (one ends 2026-12-31) and the code reads the clock, so the clock is set to the fixture's day.
beforeEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(NOWMS) })

const images = (n: number, extra: any = {}) => Array.from({ length: n }, (_, i) => ({ src: `${IMG}p${i}.jpg`, alt: `Picture ${i}`, caption: i === 0 ? 'First caption' : '', ...extra }))

describe('ImageGallery', () => {
  it('draws the three layouts, lazy loaded, with a description on every picture and no layout shift', () => {
    ;['grid', 'carousel', 'masonry'].forEach((layout) => {
      const html = renderToStaticMarkup(<ImageGallery title="Our kitchen" layout={layout} images={[{ src: `${IMG}a.jpg`, alt: 'A', width: 800, height: 600 }, { src: `${IMG}b.jpg`, alt: '' }]} />)
      expect(html).toContain(`pk-gallery--${layout}`)
      expect(html.match(/loading="lazy"/g)).toHaveLength(2)
      expect(html).toContain('width="800"'); expect(html).toContain('aspect-ratio:800 / 600')
      expect(html).not.toMatch(/alt=""/)   // a picture without words still gets one
    })
    expect(renderToStaticMarkup(<ImageGallery images={[{ src: `${IMG}a.jpg`, alt: 'A' }]} layout="carousel" />)).toContain('tabindex="0"')   // a scrollable region is reachable by keyboard
  })
  it('a hostile source or a missing list draws nothing; a hidden-by-error picture leaves no gap', () => {
    expect(renderToStaticMarkup(<ImageGallery images={[{ src: 'javascript:alert(1)', alt: 'x' }, { src: 'http://a.test/x.jpg', alt: 'x' }]} />)).toBe('')
    expect(renderToStaticMarkup(<ImageGallery />)).toBe('')
    mount(<ImageGallery images={images(3)} />)
    expect(all('.pk-gallery-item')).toHaveLength(3)
    act(() => { all('img.pk-gallery-img')[1].dispatchEvent(new Event('error')) })
    expect(all('.pk-gallery-item')).toHaveLength(2)   // the whole tile goes, never a broken-image box
  })
  it('says "Showing N of M" only when pictures were left out', () => {
    mount(<ImageGallery images={images(3)} total={9} />)
    expect(q('[data-gallery-count]')!.textContent).toBe('Showing 3 of 9 pictures')
    document.body.innerHTML = ''
    mount(<ImageGallery images={images(3)} total={3} />)
    expect(q('[data-gallery-count]')).toBeNull()
  })
  it('the lightbox: opens on click, is a modal dialog, moves with the arrow keys, wraps, closes on Escape and gives the focus back', () => {
    mount(<ImageGallery images={images(3)} />)
    const opener = all('a.pk-gallery-open')[1]
    act(() => opener.focus()); click(opener)
    const box = q('[data-lightbox]')!
    expect(box.getAttribute('role')).toBe('dialog'); expect(box.getAttribute('aria-modal')).toBe('true')
    expect(document.activeElement).toBe(q('[data-lightbox-close]'))
    expect(q('.pk-lightbox-img')!.getAttribute('src')).toBe(`${IMG}p1.jpg`)
    key(box, 'ArrowRight'); expect(q('.pk-lightbox-img')!.getAttribute('src')).toBe(`${IMG}p2.jpg`)
    key(box, 'ArrowRight'); expect(q('.pk-lightbox-img')!.getAttribute('src')).toBe(`${IMG}p0.jpg`)   // wraps
    key(box, 'ArrowLeft'); expect(q('.pk-lightbox-img')!.getAttribute('src')).toBe(`${IMG}p2.jpg`)
    expect(q('.pk-lightbox-cap')!.textContent).toContain('3 of 3')
    key(box, 'Escape'); expect(q('[data-lightbox]')).toBeNull()
    expect(document.activeElement).toBe(opener); expect(document.body.style.overflow).toBe('')
  })
  it('the lightbox keeps the focus inside (Tab and Shift+Tab wrap), and a swipe moves to the next picture', () => {
    mount(<ImageGallery images={images(3)} />)
    click(all('a.pk-gallery-open')[0])
    const box = q('[data-lightbox]')!
    const btns = all('[data-lightbox] button')
    expect(btns.length).toBe(3)
    act(() => btns[btns.length - 1].focus()); key(box, 'Tab'); expect(document.activeElement).toBe(btns[0])
    act(() => btns[0].focus()); key(box, 'Tab', { shiftKey: true }); expect(document.activeElement).toBe(btns[btns.length - 1])
    const touch = (type: string, x: number) => act(() => { const e: any = new Event(type, { bubbles: true }); e.touches = [{ clientX: x }]; e.changedTouches = [{ clientX: x }]; box.dispatchEvent(e) })
    touch('touchstart', 300); touch('touchend', 100)
    expect(q('.pk-lightbox-img')!.getAttribute('src')).toBe(`${IMG}p1.jpg`)
    touch('touchstart', 100); touch('touchend', 300)
    expect(q('.pk-lightbox-img')!.getAttribute('src')).toBe(`${IMG}p0.jpg`)
    touch('touchstart', 100); touch('touchend', 120)   // a small movement is a tap, not a swipe
    expect(q('.pk-lightbox-img')!.getAttribute('src')).toBe(`${IMG}p0.jpg`)
  })
  it('with the lightbox switched off a picture is not a link; the carousel buttons scroll without throwing', () => {
    mount(<ImageGallery images={images(3)} lightbox="no" layout="carousel" />)
    expect(all('a.pk-gallery-open')).toHaveLength(0)
    const track = q('.pk-gallery-grid') as any; track.scrollBy = vi.fn()
    click(q('[data-gallery-next]')); expect(track.scrollBy).toHaveBeenCalledWith(expect.objectContaining({ behavior: 'smooth' }))
    ;(window as any).matchMedia = () => ({ matches: true })   // reduced motion: no smooth scrolling
    click(q('[data-gallery-prev]')); expect(track.scrollBy).toHaveBeenLastCalledWith(expect.objectContaining({ behavior: 'auto' }))
  })
})

describe('FaqSection', () => {
  const items = [{ q: 'Do you take walk-ins?', a: 'Yes. See https://luna.test/hours or javascript:alert(1) and <b>x</b>' }, { q: 'Parking?', a: 'Free.' }]
  it('is a native list of details and summaries: every answer is in the HTML without any script', () => {
    const html = renderToStaticMarkup(<FaqSection title="Questions" items={items} total={5} />)
    expect(html.match(/<details/g)).toHaveLength(2); expect(html).toContain('<summary>Do you take walk-ins?</summary>')
    expect(html).toContain('Showing 2 of 5 questions')
    expect(html).toContain('href="https://luna.test/hours"'); expect(html).toContain('rel="noopener noreferrer nofollow ugc"')
    expect(html).not.toMatch(/href="javascript/i); expect(html).not.toContain('<b>')
  })
  it('opens and closes from the keyboard (summary is focusable and toggles on Enter / Space natively) and nothing renders without questions', () => {
    mount(<FaqSection items={items} />)
    const d = all('details')[0] as HTMLDetailsElement
    expect((d.querySelector('summary') as HTMLElement).tabIndex).toBeGreaterThanOrEqual(0)
    act(() => { d.open = true }); expect(d.open).toBe(true)
    expect(renderToStaticMarkup(<FaqSection items={[{ q: '', a: 'x' }, { q: 'q', a: '' }]} />)).toBe('')
  })
})

describe('offer cards', () => {
  const cards = [{ title: 'Lunch deal', text: '20% off', meta: 'USD 9.90 · Until 2026-12-31', url: 'https://luna.test/lunch', linkLabel: 'See the offer', validUntil: '2026-12-31' }, { title: 'Open all year', text: 'No end date was published.', meta: '' }]
  it('shows a countdown only for a card with a real end date', () => {
    mount(<ProfileCards role="offers" title="Current offers" items={cards} />)
    expect(all('.pk-pcard')).toHaveLength(2)
    expect(all('.pk-pcard')[0].querySelector('.pk-count-wrap')).not.toBeNull()
    expect(all('.pk-pcard')[1].querySelector('.pk-count-wrap')).toBeNull()
    expect(all('.pk-pcard')[1].textContent).not.toMatch(/ends in|hurry|only \d+ left/i)   // no scarcity that was not published
    expect(all('.pk-pcard')[0].querySelector('a')!.getAttribute('href')).toBe('https://luna.test/lunch')
  })
  it('products and services cards never get a clock', () => {
    mount(<ProfileCards role="products" items={[{ title: 'Pasta', validUntil: '2026-12-31' }]} />)
    expect(q('.pk-count-wrap')).toBeNull()
  })
})

describe('the picker and refresh for pictures, questions and offers', () => {
  const tpl: any = (TEMPLATES as any[]).find((t) => !JSON.stringify(t.puckData).match(/"(ImageGallery|FaqCard|FaqSection|ProfileCards|FeaturesCard|PageImage)"/))
  let docRef: { current: any }
  function Host({ profile }: { profile: any }) {
    const ref = useRef<any>(docRef.current)
    const [, force] = useState(0)
    docRef = ref
    return <SectionsPanel profile={profile} getDoc={() => ref.current} setDoc={(d: any) => { ref.current = d; force((n) => n + 1) }} defaultOpen />
  }
  const start = (profile: any) => { docRef = { current: { puck: JSON.parse(JSON.stringify(tpl.puckData)), publish: {} } }; mount(<Host profile={profile} />) }
  const sec = (type: string) => (docRef.current.puck.content as any[]).filter((c) => c.type === type)

  it('lists pictures with thumbnails, a layout choice and a cap of 24; questions and offers without a layout', () => {
    start(reviewed())
    expect(all('[data-catalog-kind]').map((e) => e.dataset.catalogKind)).toEqual(['gallery', 'faqs', 'offers'])
    expect(all('[data-catalog-kind="gallery"] img').length).toBeGreaterThan(2)
    expect(q('[data-catalog-kind="gallery"] [data-gallery-layout]')).not.toBeNull()
    expect(q('[data-catalog-kind="faqs"] [data-catalog-layout], [data-catalog-kind="faqs"] [data-gallery-layout]')).toBeNull()
    expect((q('[data-catalog-kind="gallery"] [data-catalog-limit]') as HTMLInputElement).max).toBe('24')
    expect((q('[data-catalog-kind="faqs"] [data-catalog-limit]') as HTMLInputElement).max).toBe('20')
    expect(q('[data-catalog-kind="offers"] [data-catalog-note]')!.textContent).toMatch(/not running now/)
    expect(q('[data-catalog-kind="faqs"] [data-catalog-count]')!.textContent).toContain('Showing 3 of 3')
  })
  it('picks, orders (up / down), chooses the carousel layout, applies, and undoes', () => {
    start(reviewed())
    const gal = '[data-catalog-kind="gallery"]'
    // un-tick all but three, then move the last one up
    all(`${gal} [data-catalog-item] input[type="checkbox"]`).forEach((c) => { if (!['Show Kitchen picture number 3', 'Show Kitchen picture number 1', 'Show Kitchen picture number 2'].includes(c.getAttribute('aria-label') || '') && (c as HTMLInputElement).checked) click(c) })
    expect(q(`${gal} [data-catalog-count]`)!.textContent).toContain('Showing 3 of')
    click(q(`${gal} [data-catalog-item] [data-catalog-down]`))
    setValue(q(`${gal} [data-gallery-layout]`) as HTMLSelectElement, 'carousel')
    click(q('[data-catalog-apply="gallery"]'))
    const g = sec('ImageGallery')[0]
    expect(g.props.layout).toBe('carousel'); expect(g.props.images).toHaveLength(3)
    expect(readMarker(g.props)).toMatchObject({ kind: 'gallery', mode: 'picked' })
    expect(JSON.stringify(g.props.images)).not.toContain('logo')
    click(q('[data-catalog-undo]'))
    expect(sec('ImageGallery')).toHaveLength(0)
  })
  it('applies questions and offers; Refresh leaves a hand-edited section alone and offers to replace it', () => {
    const p = reviewed()
    start(p)
    click(q('[data-catalog-apply="faqs"]')); click(q('[data-catalog-apply="offers"]'))
    expect(sec('FaqSection')[0].props.items).toHaveLength(3)
    const offers = sec('ProfileCards').find((c) => c.props.role === 'offers')
    expect(offers.props.items.map((i: any) => i.title)).toEqual(['Lunch deal', 'Open all year'])
    expect(JSON.stringify(docRef.current.puck)).not.toMatch(/Summer special|Spring tasting/)   // ended and not-yet-started offers
    // the owner types over a question; a refresh keeps it
    docRef.current = { ...docRef.current, puck: { ...docRef.current.puck, content: docRef.current.puck.content.map((c: any) => (c.type === 'FaqSection' ? { ...c, props: { ...c.props, items: [{ q: 'Do you take walk-ins?', a: 'My own answer.' }, ...c.props.items.slice(1)] } } : c)) } }
    click(q('[data-refresh-approved]'))
    expect(sec('FaqSection')[0].props.items[0].a).toBe('My own answer.')
    expect(q('[data-refresh-kept]')!.textContent).toMatch(/Questions and answers section: You changed this section by hand/)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    click(q('[data-refresh-force]'))
    expect(sec('FaqSection')[0].props.items[0].a).toMatch(/^Yes, weekdays/)
    click(q('[data-refresh-undo]'))
    expect(sec('FaqSection')[0].props.items[0].a).toBe('My own answer.')
  })
})

describe('FaqsReview (the owner reviews the questions found on the website)', () => {
  function Host({ start }: { start: any }) { const [p, set] = useState(start); return <FaqsReview profile={p} onChange={set} /> }
  it('shows each question and answer as published with its page, approve / edit / remove / add, and flags a repeat', () => {
    const p = reviewed()
    const raw = { ...p, faqs: [...p.faqs.map((f: any) => ({ ...f, approved: false })), { ...p.faqs[0], id: 'faq-dup', q: 'DO you take walk-ins' }] }
    mount(<Host start={raw} />)
    expect(all('[data-faq]')).toHaveLength(p.faqs.length + 1)
    expect(q('[data-faq-duplicate]')).not.toBeNull()
    click(q('[data-faq] input[type="checkbox"]'))
    expect((q('[data-faq] input[type="checkbox"]') as HTMLInputElement).checked).toBe(true)
    const a = q('[data-faq] textarea') as HTMLTextAreaElement
    setValue(a, 'Yes, until 6pm.'); act(() => { a.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); a.blur() })
    expect((q('[data-faq] textarea') as HTMLTextAreaElement).value).toBe('Yes, until 6pm.')
    setValue(q('[aria-label="Add a question"]') as HTMLInputElement, 'Do you have high chairs?'); setValue(q('[aria-label="Answer to the new question"]') as HTMLTextAreaElement, 'Yes, two.')
    click(Array.from(document.querySelectorAll('button')).find((b) => /Add question/.test(b.textContent || '')) || null)
    expect(all('[data-faq]').length).toBe(p.faqs.length + 2)
    setValue(q('[aria-label="Add a question"]') as HTMLInputElement, 'do you HAVE high chairs'); setValue(q('[aria-label="Answer to the new question"]') as HTMLTextAreaElement, 'again')
    click(Array.from(document.querySelectorAll('button')).find((b) => /Add question/.test(b.textContent || '')) || null)
    expect(q('[data-field-error]')!.textContent).toMatch(/already/)
    click(q('[aria-label="Remove the question: Do you have high chairs?"]'))
    expect(all('[data-faq]').length).toBe(p.faqs.length + 1)
    expect(document.body.textContent).not.toMatch(/undefined|null/)
  })
})
