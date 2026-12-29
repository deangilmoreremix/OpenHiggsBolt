/* eslint-disable @typescript-eslint/no-explicit-any */
// VO-10 campaign verification, stage 0: business discovery with STAND-IN Overpass and Nominatim (global fetch is replaced; nothing reaches a real service).
// Runs the REAL Overpass/Nominatim clients (src/server/businessDiscovery) and writes the made-up businesses as the contacts the later stages use.
//   CAMPAIGN_N=<contacts> CAMPAIGN_OUT=<dir> npx vitest run -c scripts/e2e-outreach-vo10-campaign/vitest.config.ts discover
import { describe, it, expect, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { discoverBusinesses, OVERPASS_RESULT_LIMIT, __resetOverpassCircuitBreakerForTests } from '../../src/server/businessDiscovery/overpassProvider'
import { geocodeText, __resetNominatimClientForTests } from '../../src/server/businessDiscovery/nominatimClient'
import { __resetNominatimRateGateForTests } from '../../src/server/businessDiscovery/nominatimRateGate'
import { OSM_USER_AGENT } from '../../src/server/businessDiscovery/osmPolicy'
import { leadsToCsv } from '../../src/shared/personalization/leadInsights'

const N = Number(process.env.CAMPAIGN_N || 5)
const OUT = process.env.CAMPAIGN_OUT || path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true })
const EP = ['https://a.overpass.standin.test/api/interpreter', 'https://b.overpass.standin.test/api/interpreter']
const AREAS = ['Standin City 1', 'Standin City 2', 'Standin City 3', 'Standin City 4', 'Standin City 5']
const NICHES = ['restaurants-food', 'restaurants-food', 'restaurants-food', 'restaurants-food', 'restaurants-food']
const PER_SEARCH = Math.min(25, OVERPASS_RESULT_LIMIT)

describe(`stage 0: discovery of ${N} made-up businesses (stand-in Overpass + Nominatim)`, () => {
  it('finds them with the real clients, one request at a time, and writes the contacts', async () => {
    __resetOverpassCircuitBreakerForTests(); __resetNominatimClientForTests(); __resetNominatimRateGateForTests()
    const calls: { service: string; url: string; at: number; ua: string }[] = []; let inFlight = 0; let maxInFlight = 0; let searchNo = -1
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any, init: any) => {
      const url = String(input); const ua = String(init?.headers?.['User-Agent'] || (init?.headers instanceof Headers ? init.headers.get('user-agent') : '') || '')
      inFlight++; maxInFlight = Math.max(maxInFlight, inFlight); await new Promise((r) => setTimeout(r, 5)); inFlight--
      if (/overpass/.test(url)) {
        calls.push({ service: 'overpass', url, at: Date.now(), ua }); searchNo += 1
        const base = searchNo * PER_SEARCH
        const elements = Array.from({ length: PER_SEARCH }, (_, k) => { const i = base + k; return { type: 'node', id: 9_000_000 + i, lat: 26.1 + i * 1e-4, lon: -80.1 - i * 1e-4, tags: { amenity: 'restaurant', name: `Standin Biz ${i}`, website: `https://biz${i}.example/`, phone: `+1 555 01${String(i).padStart(2, '0')}`, 'addr:city': 'Standin City', 'addr:street': `${i} Test St` } } })
        return { ok: true, status: 200, headers: new Headers(), json: async () => ({ elements }) } as any
      }
      calls.push({ service: 'nominatim', url, at: Date.now(), ua })
      return { ok: true, status: 200, headers: new Headers(), json: async () => [{ lat: '26.1', lon: '-80.1', display_name: 'Standin City, Testland' }] } as any
    })
    const searches = Math.ceil(N / PER_SEARCH); const found: any[] = []; const t0 = Date.now()
    for (let s = 0; s < searches; s += 1) {
      const geo: any = await geocodeText(AREAS[s % AREAS.length])
      expect(geo).toBeTruthy()
      const recs = await discoverBusinesses({ niche: NICHES[s % NICHES.length] as any, latitude: 26.1 + s * 0.5, longitude: -80.1 + s * 0.5, radiusMiles: 10 + s, limit: PER_SEARCH, __endpoints: EP } as any)
      found.push(...recs)
    }
    const secs = (Date.now() - t0) / 1000
    const unique = [...new Map(found.map((r: any) => [r.website, r])).values()].slice(0, N)
    expect(unique.length).toBe(N)
    const ov = calls.filter((c) => c.service === 'overpass'); const nm = calls.filter((c) => c.service === 'nominatim')
    const gaps = (xs: typeof calls) => xs.slice(1).map((c, i) => c.at - xs[i].at)
    expect(maxInFlight, 'never two requests at once').toBe(1)
    expect(ov.length, 'one overpass request per search (first endpoint answered; no fan-out)').toBe(searches)
    expect(ov.every((c) => c.url === EP[0])).toBe(true)
    expect(Math.min(...gaps(ov), Infinity) >= 950, 'overpass starts are >= 1 s apart').toBe(true)
    expect(Math.min(...gaps(nm), Infinity) >= 950, 'nominatim starts are >= 1 s apart').toBe(true)
    expect(unique.every((r: any) => /^https:\/\/biz\d+\.example\/?$/.test(r.website))).toBe(true)
    // the contacts the studio stages use: made-up names and *.example addresses only
    const contacts = unique.map((r: any, i: number) => ({ id: `p${i}`, firstName: `Pat${i}`, lastName: 'Test', email: `pat${i}@biz${i}.example`, company: r.name, jobTitle: 'Owner', website: r.website.replace(/\/?$/, '/'), address: r.address || '', backgroundImage: '', linkedin: '' }))
    expect(contacts.every((c) => /\.example$/.test(new URL(c.website).hostname) && /@biz\d+\.example$/.test(c.email))).toBe(true)
    const csv = leadsToCsv(unique as any, { attribution: true }); const csvNoOsm = leadsToCsv(unique.map((r: any) => ({ ...r, source: 'CSV_IMPORT' })) as any, { attribution: true }); const csvOff = leadsToCsv(unique as any)
    const attributionRows = (t: string) => t.split('\r\n').filter((l) => /OpenStreetMap contributors/.test(l)).length
    expect(attributionRows(csv), 'OSM leads + attribution on: one credit row').toBe(1)
    expect(attributionRows(csvNoOsm), 'no OSM lead: no credit row').toBe(0)
    expect(attributionRows(csvOff), 'attribution off (default): none').toBe(0)
    fs.writeFileSync(path.join(OUT, `contacts-${N}.json`) /* the file driver.cjs reads */, JSON.stringify(contacts, null, 1))
    fs.writeFileSync(path.join(OUT, 'leads.csv'), csv)
    fs.writeFileSync(path.join(OUT, 'stage0.json'), JSON.stringify({ n: N, searches, overpassRequests: ov.length, nominatimRequests: nm.length, maxInFlight, secs, overpassGapsMs: gaps(ov), nominatimGapsMs: gaps(nm), userAgentSample: OSM_USER_AGENT, csvAttributionRows: { osm: attributionRows(csv), nonOsm: attributionRows(csvNoOsm), off: attributionRows(csvOff) }, resultLimitPerQuery: OVERPASS_RESULT_LIMIT }, null, 1))
  })
})
