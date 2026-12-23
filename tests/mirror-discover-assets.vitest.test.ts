import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

// The Netlify mirror is a hand-maintained copy of the app routes. This guards the discovery route (which the Video Outreach studio now uses):
// every relative import must exist in the mirror (the Beam client was missing, so a deep scan could not run on the deployed site), and the
// mirror must expose the same methods and Beam wiring as the app route.
const APP_PATH = 'app/api/personalization/discover-assets/route.ts'
const APP = resolve(APP_PATH)
const MIRROR = resolve('netlify/functions/_personalization/app/api/personalization/discover-assets/route.ts')
const resolves = (from: string, spec: string) => ['', '.ts', '.tsx', '.js', '/index.ts'].some((ext) => existsSync(resolve(dirname(from), spec) + ext))
const relImports = (file: string) => [...readFileSync(file, 'utf8').matchAll(/from '(\.[^']+)'/g)].map((m) => m[1])

describe('discover-assets mirror', () => {
  it('every relative import in the mirror route resolves inside the mirror', () => {
    const missing = relImports(MIRROR).filter((s) => !resolves(MIRROR, s))
    expect(missing).toEqual([])
    const beam = resolve('netlify/functions/_personalization/src/server/discoveryBeamClient.ts')
    expect(relImports(beam).filter((s) => !resolves(beam, s))).toEqual([])
  })
  it('exposes the same HTTP methods as the app route (GET, POST: cancel is its own route)', () => {
    const methods = (f: string) => [...readFileSync(f, 'utf8').matchAll(/export async function (GET|POST|DELETE|PUT|PATCH)\b/g)].map((m) => m[1]).sort()
    expect(methods(MIRROR)).toEqual(methods(APP))
    expect(methods(APP)).toEqual(['GET', 'POST'])
  })
  it('cancels with POST in its own route, the same in the app and in the mirror', () => {
    const cancel = (root: string) => resolve(root, 'cancel/route.ts')
    const appCancel = cancel(dirname(APP)); const mirrorCancel = cancel(dirname(MIRROR))
    expect(existsSync(appCancel) && existsSync(mirrorCancel)).toBe(true)
    const methods = (f: string) => [...readFileSync(f, 'utf8').matchAll(/export async function (GET|POST|DELETE|PUT|PATCH)\b/g)].map((m) => m[1]).sort()
    expect(methods(appCancel)).toEqual(['POST'])
    expect(methods(mirrorCancel)).toEqual(['POST'])
    // The two files are the same apart from where their imports point.
    const body = (f: string) => readFileSync(f, 'utf8').replace(/from '[^']+'/g, "from ''")
    expect(body(mirrorCancel)).toBe(body(appCancel))
  })
})

// Files that must stay the same as the canonical copy, apart from where their imports point (the mirror uses relative paths and shims, the app
// uses the `@/` alias). A change made only in the app, such as the saved profile's `ownerId`/`origin`, now fails here instead of drifting.
// Not listed on purpose: the other mirrored files that already differ for their own reasons (for example the discovery jobs table name).
const MIRRORED_SAME_BODY: Array<[canonical: string, mirror: string]> = [
  ['src/shared/personalization/savedProfile.ts', 'netlify/functions/_personalization/src/shared/personalization/savedProfile.ts'],
  ['src/server/discoveryBeamClient.ts', 'netlify/functions/_personalization/src/server/discoveryBeamClient.ts'],
  ['src/server/discoveryBeamPoll.ts', 'netlify/functions/_personalization/src/server/discoveryBeamPoll.ts'],
  ['src/server/discoveryErrors.ts', 'netlify/functions/_personalization/src/server/discoveryErrors.ts'],
  ['src/server/discoveryBeamResume.ts', 'netlify/functions/_personalization/src/server/discoveryBeamResume.ts'],
  ['app/api/personalization/discover-assets/status/route.ts', 'netlify/functions/_personalization/app/api/personalization/discover-assets/status/route.ts'],
]
const noImports = (f: string) => readFileSync(resolve(f), 'utf8').replace(/(from|import)\s*\(?\s*'[^']*'/g, "$1 ''")

describe('mirrored files match their canonical copy (apart from import paths)', () => {
  it.each(MIRRORED_SAME_BODY)('%s', (canonical, mirror) => {
    expect(existsSync(resolve(mirror))).toBe(true)
    expect(noImports(mirror)).toBe(noImports(canonical))
  })
  it('the saved profile mirror carries ownerId and origin (a saved profile is offered only to the account that saved it)', () => {
    const text = readFileSync(resolve('netlify/functions/_personalization/src/shared/personalization/savedProfile.ts'), 'utf8')
    expect(text).toMatch(/ownerId\?: string/)
    expect(text).toMatch(/origin\?: 'video-pages'/)
    expect(text).toMatch(/export function snapshotForSave/)
  })
  it('the discover-assets route mirror differs from the app route only in its two known lines (env error detail, job-create log message)', () => {
    const lines = (f: string) => noImports(f).split('\n').filter((l) => !/Server configuration error|Failed to create discovery job/.test(l))
    expect(lines('netlify/functions/_personalization/app/api/personalization/discover-assets/route.ts')).toEqual(lines(APP_PATH))
  })
})
