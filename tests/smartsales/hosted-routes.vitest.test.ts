/**
 * The frame navigation covers every original Décroche screen. The allowlist is checked against the REAL Symfony controllers in
 * apps/decroche (route paths and manager guards are parsed from the PHP), so a renamed or removed route, or a screen the original
 * app's menu links to that the studio forgot, fails here.
 */
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { HOSTED_VIEWS, HOSTED_GROUPS, hostedUrl, hostedView, isAllowedHostedUrl, isHostedViewId, hostedHref } from '@/src/lib/smartsales/hostedRoutes'

const ctrlDir = path.resolve(__dirname, '../../apps/decroche/src/Controller')
interface PhpRoute { name: string; path: string; methods: string[]; manager: boolean }

function parseControllers(): PhpRoute[] {
  const out: PhpRoute[] = []
  for (const f of fs.readdirSync(ctrlDir).filter((x) => x.endsWith('.php'))) {
    const src = fs.readFileSync(path.join(ctrlDir, f), 'utf8')
    const classAt = src.search(/\nfinal class|\nclass |\nabstract class/)
    const head = src.slice(0, classAt)
    const prefix = head.match(/#\[Route\('([^']*)'\)\]/)?.[1] ?? ''
    const classManager = /#\[IsGranted\('ROLE_MANAGER'\)\]/.test(head)
    const body = src.slice(classAt)
    const re = /((?:\s*#\[[^\n]*\]\n)+)\s*public function/g
    let m: RegExpExecArray | null
    while ((m = re.exec(body))) {
      const attrs = m[1]
      const r = attrs.match(/#\[Route\('([^']*)',\s*name:\s*'([^']+)'(?:,\s*methods:\s*\[([^\]]*)\])?/)
      if (!r) continue
      out.push({ name: r[2], path: `${prefix}${r[1]}` || '/', methods: (r[3] || 'GET').replace(/['\s]/g, '').split(','), manager: classManager || /IsGranted\('ROLE_MANAGER'\)/.test(attrs) })
    }
  }
  return out
}
const php = parseControllers()

describe('hosted (original Décroche) screens', () => {
  it('parses the original controllers', () => { expect(php.length).toBeGreaterThan(30) })

  it('has unique ids, clean paths and a group for every screen', () => {
    expect(new Set(HOSTED_VIEWS.map((v) => v.id)).size).toBe(HOSTED_VIEWS.length)
    for (const v of HOSTED_VIEWS) {
      expect(v.path).toMatch(/^\/[a-z0-9/_-]*$/)
      expect(v.path).not.toMatch(/\/\//)
      expect(HOSTED_GROUPS.some((g) => g.id === v.group)).toBe(true)
      expect(v.help.length).toBeGreaterThan(10)
    }
  })

  it.each(HOSTED_VIEWS.map((v) => [v.id, v] as const))('%s is a real GET route of the original app, with the right manager guard', (_id, v) => {
    const hit = php.find((r) => r.path === v.path && r.methods.includes('GET'))
    expect(hit, `${v.path} is not a GET route in apps/decroche/src/Controller`).toBeTruthy()
    expect(v.manager).toBe(hit!.manager)
  })

  it('covers every top-level screen the original menu links to (base.html.twig nav)', () => {
    const twig = fs.readFileSync(path.resolve(__dirname, '../../apps/decroche/templates/base.html.twig'), 'utf8')
    const nav = twig.slice(twig.indexOf('<nav class="nav"'), twig.indexOf('</nav>'))
    const names = [...nav.matchAll(/path\('([a-z_]+)'\)/g)].map((m) => m[1])
    expect(names.length).toBeGreaterThanOrEqual(8)
    for (const n of new Set(names)) {
      const route = php.find((r) => r.name === n)
      expect(route, `route ${n}`).toBeTruthy()
      expect(HOSTED_VIEWS.some((v) => v.path === route!.path), `the menu links to ${n} (${route!.path}) but the studio frame navigation does not`).toBe(true)
    }
  })

  it('also covers the screens behind the menu: calls, prepare, offer, situations, scorecard, new scenario, profile', () => {
    for (const p of ['/calls', '/prepare', '/offer', '/settings/situations', '/settings/scorecard', '/library/new', '/me']) expect(HOSTED_VIEWS.some((v) => v.path === p), p).toBe(true)
  })

  it('builds a URL only for a known id and a plain http(s) origin', () => {
    expect(hostedUrl('https://smartsales.smartvid.app', 'team')).toBe('https://smartsales.smartvid.app/team')
    expect(hostedUrl('https://smartsales.smartvid.app/ignored/path?x=1', 'home')).toBe('https://smartsales.smartvid.app/')
    expect(hostedUrl('https://pod.example', 'nope')).toBeNull()
    expect(hostedUrl('javascript:alert(1)', 'team')).toBeNull()
    expect(hostedUrl('https://user:pw@pod.example', 'team')).toBeNull()
    expect(hostedUrl(null, 'team')).toBeNull()
    expect(hostedUrl('not a url', 'team')).toBeNull()
  })

  it('isAllowedHostedUrl accepts only an allowlisted path on the pod origin', () => {
    const o = 'https://pod.example'
    expect(isAllowedHostedUrl('https://pod.example/team', o)).toBe(true)
    expect(isAllowedHostedUrl('https://pod.example/team?x=1', o)).toBe(false)
    expect(isAllowedHostedUrl('https://pod.example/api/host/key', o)).toBe(false)
    expect(isAllowedHostedUrl('https://pod.example/logout', o)).toBe(false)
    expect(isAllowedHostedUrl('https://evil.example/team', o)).toBe(false)
    expect(isAllowedHostedUrl('https://pod.example/team', null)).toBe(false)
  })

  it('ids and deep links', () => {
    expect(isHostedViewId('team')).toBe(true)
    expect(isHostedViewId('settings/ai-key')).toBe(false)
    expect(isHostedViewId(undefined)).toBe(false)
    expect(hostedView('progress')?.feature).toBe('dashboard')
    expect(hostedHref('team')).toBe('/studio/smartsales?intent=hosted&view=team')
  })

  it('maps every requested original feature to a screen', () => {
    const features = new Set(HOSTED_VIEWS.map((v) => v.feature))
    for (const f of ['dashboard', 'original AI sales agents', 'business profile', 'team training', 'training scenarios', 'prospect simulation', 'practice history', 'conversation evaluation']) expect(features.has(f), f).toBe(true)
  })
})
