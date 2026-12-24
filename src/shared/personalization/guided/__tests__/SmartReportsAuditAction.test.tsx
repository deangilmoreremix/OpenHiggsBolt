// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { SmartReportsAuditAction } from '../SmartReportsAuditAction'

describe('Audit website (Lead Finder -> SmartReports)', () => {
  afterEach(cleanup)
  it('links to the audit with the business filled in, in a new tab, without starting anything', () => {
    const { container } = render(<SmartReportsAuditAction website="https://acme.example/" name="Acme" place="Austin, TX" />)
    const a = container.querySelector('a[data-audit-website]') as HTMLAnchorElement
    expect(a.getAttribute('href')).toBe('/studio/smartreports?website=https%3A%2F%2Facme.example%2F&name=Acme&place=Austin%2C+TX')
    expect(a.target).toBe('_blank'); expect(a.rel).toContain('noopener'); expect(a.textContent).toContain('Audit website')
  })
  it('renders nothing for a business with no usable website', () => {
    for (const website of [null, undefined, '', 'javascript:alert(1)', 'facebook.com/acme']) expect(render(<SmartReportsAuditAction website={website} name="Acme" />).container.innerHTML).toBe('')
  })
})
