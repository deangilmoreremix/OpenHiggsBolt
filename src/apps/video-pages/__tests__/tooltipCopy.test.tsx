// @vitest-environment jsdom
import React from 'react'
import { describe, expect, it } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { VP_TIPS } from '../tooltipCopy'
import VpTip from '../VpTip'
import { puckConfig } from '@/src/lib/landingPages/puck/config.jsx'

const REQUIRED = ['featuredItem', 'featuredVideo', 'brandColor', 'brandFont', 'brandLogo', 'personalLinks', 'personalPageApproval', 'bulkSelect', 'bulkVideos', 'csvImport', 'bulkRetryCancel', 'bulkConcurrency', 'bulkSameName', 'bulkBusinessLinks', 'afterSubmit', 'afterRules', 'statViews', 'statUnique', 'statPlays', 'statCompleted', 'statCompletion', 'statClicks', 'statLeads', 'statLeadRate', 'statBookingPurchase', 'publishQr', 'publishShareCard', 'saveConflict', 'scheduleGoLive', 'scheduleExpiry', 'offerWindow']

describe('Video Pages tooltip copy', () => {
  it('has copy for every listed control, none empty', () => {
    for (const id of REQUIRED) expect(Object.keys(VP_TIPS), id).toContain(id)
    for (const [id, t] of Object.entries(VP_TIPS)) {
      expect(t.label.trim(), id).not.toBe('')
      expect(t.text.trim().length, id).toBeGreaterThan(20)
      expect(t.text.length, id).toBeLessThan(420)
    }
  })
  it('does not use marketing claims', () => {
    for (const t of Object.values(VP_TIPS)) expect(t.text).not.toMatch(/\b(best|boost|skyrocket|guarantee|revolution)/i)
  })
  it('is attached to the Puck fields', () => {
    const root: any = puckConfig.root.fields
    expect(root.accent.labelIcon).toBeTruthy(); expect(root.headingFont.labelIcon).toBeTruthy(); expect(root.afterSubmit.labelIcon).toBeTruthy()
  })
})

describe('VpTip', () => {
  it('opens on focus and tap, names itself with aria-describedby, closes on Escape', () => {
    render(<VpTip id="statViews" />)
    const b = screen.getByRole('button', { name: /Help: Views/ })
    expect(screen.queryByRole('tooltip')).toBeNull()
    act(() => { b.focus() })
    const tip = screen.getByRole('tooltip')
    expect(tip.textContent).toBe(VP_TIPS.statViews.text)
    expect(b.getAttribute('aria-describedby')).toBe(tip.id)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('tooltip')).toBeNull()
    fireEvent.click(b)
    expect(screen.getByRole('tooltip')).toBeTruthy()
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('tooltip')).toBeNull()
  })
})
