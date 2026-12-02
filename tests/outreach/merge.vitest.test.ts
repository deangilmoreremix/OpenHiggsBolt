import { describe, it, expect } from 'vitest'
import { renderTemplate, renderMessage, mailtoUrl, problemsFor, recipientsFromCsv, exportMergeCsv } from '@/src/lib/outreach/merge'

const campaign = { subject: 'Hi {{company}}', body: 'Hey {{firstname}}, watch {{video_link}}', video_url: 'https://cdn.example.com/a.mp4' }

describe('video outreach merge', () => {
  it('fills tags and blanks unknown ones', () => {
    expect(renderTemplate('{{ firstname }} {{nope}}!', { firstname: 'Ann' })).toBe('Ann !')
  })
  it('uses the recipient video over the campaign video', () => {
    const m = renderMessage(campaign, { fields: { email: 'a@b.co', firstname: 'Ann', company: 'Acme' }, video_url: 'https://cdn.example.com/ann.mp4' })
    expect(m.body).toBe('Hey Ann, watch https://cdn.example.com/ann.mp4')
    expect(m.subject).toBe('Hi Acme')
  })
  it('flags missing email and missing video', () => {
    expect(problemsFor({ ...campaign, video_url: null }, { fields: {}, video_url: null })).toEqual(['No email address', 'No video link'])
    expect(problemsFor(campaign, { fields: { email: 'a@b.co' }, video_url: null })).toEqual([])
  })
  it('encodes mailto links', () => {
    expect(mailtoUrl({ to: 'a@b.co', subject: 'A & B', body: 'x\ny' })).toBe('mailto:a%40b.co?subject=A%20%26%20B&body=x%0Ay')
  })
  it('imports a CSV, skipping duplicates and bad emails, and requires an email column', () => {
    const r = recipientsFromCsv('Email,First Name,Company\nann@x.co,Ann,Acme\nann@x.co,Dup,Acme\nbad,Bob,B\n', ['zed@x.co'])
    expect(r.recipients.map((x) => x.fields.email)).toEqual(['ann@x.co'])
    expect(r.skipped.map((s) => s.reason).sort()).toEqual(['duplicate', 'invalid email'])
    expect(recipientsFromCsv('Name\nAnn\n').skipped[0].reason).toBe('no email column')
  })
  it('neutralizes spreadsheet formulas in the export', () => {
    const csv = exportMergeCsv(campaign, [{ fields: { email: 'a@b.co', firstname: '=cmd()' }, video_url: null, status: 'draft' }])
    expect(csv).toContain("'=cmd()")
  })
})
