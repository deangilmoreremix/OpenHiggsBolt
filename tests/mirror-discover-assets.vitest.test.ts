import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

// The Netlify mirror is a hand-maintained copy of the app routes. This guards the discovery route (which the Video Outreach studio now uses):
// every relative import must exist in the mirror (the Beam client was missing, so a deep scan could not run on the deployed site), and the
// mirror must expose the same methods and Beam wiring as the app route.
const APP = resolve('app/api/personalization/discover-assets/route.ts')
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
  it('exposes the same HTTP methods as the app route (GET, POST, DELETE)', () => {
    const methods = (f: string) => [...readFileSync(f, 'utf8').matchAll(/export async function (GET|POST|DELETE|PUT|PATCH)\b/g)].map((m) => m[1]).sort()
    expect(methods(MIRROR)).toEqual(methods(APP))
    expect(methods(APP)).toEqual(['DELETE', 'GET', 'POST'])
  })
  it('keeps the cancel handler identical apart from import paths', () => {
    const tail = (f: string) => readFileSync(f, 'utf8').slice(readFileSync(f, 'utf8').indexOf('export async function DELETE'))
    expect(tail(MIRROR)).toBe(tail(APP))
  })
})
