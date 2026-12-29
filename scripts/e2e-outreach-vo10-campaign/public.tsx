/* eslint-disable @typescript-eslint/no-explicit-any */
// What a recipient's browser gets from the REAL public route (app/p/[slug]/page.tsx): its metadata (the link preview) and the page data, rendered with the real Puck components.
// Stand-ins: the database (fakedb) and Next's request helpers (mocked in the test file). Not a deployed page, not a CDN, not a real viewer.
import { renderToString } from 'react-dom/server'
import { Render } from '@puckeditor/core'
import { puckConfig } from '../../src/lib/landingPages/puck/config.jsx'
import { PageContext } from '../../src/lib/landingPages/puck/context.js'
import { previewMetaTags } from '../../apps/video-outreach/src/lib/outreach/thumb/link.js'

export async function renderPublic(pageId: string, contactId: string | null, opts: { origin?: string } = {}) {
  const route: any = await import('../../app/p/[slug]/page')
  const sp = contactId ? { c: contactId } : {}
  const meta: any = await route.generateMetadata({ params: Promise.resolve({ slug: pageId }), searchParams: Promise.resolve(sp) })
  let el: any = null; let notFound = false
  try { el = await route.default({ params: Promise.resolve({ slug: pageId }), searchParams: Promise.resolve(sp) }) } catch (e: any) { if (String(e?.message) === 'NOT_FOUND') notFound = true; else throw e }
  if (notFound || !el) return { notFound: true, meta, html: '', head: '', poster: '', og: '', props: null }
  const props = el.props
  const html = renderToString(<PageContext.Provider value={{ page: props.page, tokens: props.tokens || {}, personalLink: !!props.contactId, now: props.serverNow, handlers: {}, preview: false } as any}><Render config={puckConfig as any} data={props.data} /></PageContext.Provider>)
  const og = (meta?.openGraph?.images?.[0] as string) || ''
  const head = previewMetaTags({ image: og, title: meta?.openGraph?.title || meta?.title || '', description: '', url: `${opts.origin || 'https://go.standin.test'}/p/${pageId}`, imageWidth: 960, imageHeight: 540 })
  return { notFound: false, meta, html, head, poster: props.page.poster_url || '', og, props }
}
