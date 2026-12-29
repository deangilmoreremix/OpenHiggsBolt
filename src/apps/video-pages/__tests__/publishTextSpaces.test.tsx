// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, beforeEach } from 'vitest'
import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react-dom/test-utils'
;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
import PublishPanel from '../PublishPanel'
import { sanitizePublish } from '@/src/lib/landingPages/enhance/publishing.js'

let latest: any = null
function Host() {
  const [pub, setPub] = useState<any>({})
  return <PublishPanel page={{ title: 'T' }} publish={pub} onChange={(n: any) => { latest = n; setPub(sanitizePublish(n)) }} />
}

// Simulates typing one character at a time through React's value setter, as a browser does.
const typeChars = (el: HTMLInputElement | HTMLTextAreaElement, text: string) => {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  const set = Object.getOwnPropertyDescriptor(proto, 'value')!.set!
  let cur = ''
  for (const ch of text) {
    cur += ch
    act(() => { set.call(el, cur); el.dispatchEvent(new Event('input', { bubbles: true })) })
    cur = el.value
  }
}

describe('Publish text fields keep spaces while typing', () => {
  beforeEach(() => { document.body.innerHTML = ''; latest = null })
  it.each([['pp-seo', 'seoTitle'], ['pp-desc', 'metaDescription'], ['pp-ogt', 'ogTitle'], ['pp-ogd', 'ogDescription'], ['pp-exm', 'expiredMessage']])('%s', (id, key) => {
    const host = document.createElement('div'); document.body.appendChild(host)
    act(() => { createRoot(host).render(<Host />) })
    const el = host.querySelector('#' + id) as HTMLInputElement
    typeChars(el, 'Hello big world')
    expect(el.value).toBe('Hello big world')
    expect(latest[key]).toBe('Hello big world')
    typeChars(el, 'Trailing ')
    expect(el.value).toBe('Trailing ')
    act(() => { el.dispatchEvent(new FocusEvent('focusout', { bubbles: true })) })
    expect(el.value).toBe('Trailing')
  })
})
