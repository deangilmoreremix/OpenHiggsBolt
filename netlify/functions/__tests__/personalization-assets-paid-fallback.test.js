/**
 * The paid Firecrawl fallback in discoverBusinessAssetsFreeFirst needs an explicit per-request opt-in
 * (allowPaidFallback === true) on top of FIRECRAWL_API_KEY. No network: DNS and fetch are stubbed.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('node:dns/promises', () => ({ lookup: vi.fn(async () => [{ address: '93.184.216.34', family: 4 }]) }));

import { discoverBusinessAssetsFreeFirst } from '../_shared/_personalizationAssets.js';

const FIRECRAWL = 'https://firecrawl.test/v2/scrape';
let calls;
let counter = 0;
const site = () => `https://no-images-${(counter += 1)}.example`;   // a fresh site each time so the 5 minute result cache never hides a call

beforeEach(() => {
  calls = [];
  vi.stubEnv('FIRECRAWL_API_KEY', 'test-key-not-real');
  vi.stubEnv('FIRECRAWL_API_URL', FIRECRAWL);
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    calls.push(String(url));
    if (String(url).startsWith(FIRECRAWL)) return { ok: true, status: 200, headers: new Headers(), json: async () => ({}) };
    if (/^https:\/\/no-images-\d+\.example\/?$/.test(String(url))) {
      return new Response('<html><body><h1>No pictures here</h1></body></html>', { status: 200, headers: { 'content-type': 'text/html' } });
    }
    return new Response('', { status: 404 });
  }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

const paidCalls = () => calls.filter((u) => u.startsWith(FIRECRAWL));

describe('discoverBusinessAssetsFreeFirst paid fallback', () => {
  it('makes no paid call without the opt-in, even with the key set and nothing found', async () => {
    const r = await discoverBusinessAssetsFreeFirst({ websiteUrl: site() });
    expect(r.discoveredAssets).toHaveLength(0);
    expect(paidCalls()).toHaveLength(0);
    expect(r.providerAttempts).not.toContain('FIRECRAWL');
    expect(r.firecrawlUsed).toBe(false);
  });
  it.each([['"true"', 'true'], ['1', 1], ['an object', {}]])('does not treat %s as an opt-in', async (_l, value) => {
    await discoverBusinessAssetsFreeFirst({ websiteUrl: site(), allowPaidFallback: value });
    expect(paidCalls()).toHaveLength(0);
  });
  it('calls the paid fallback only with allowPaidFallback === true and the key', async () => {
    const r = await discoverBusinessAssetsFreeFirst({ websiteUrl: site(), allowPaidFallback: true });
    expect(paidCalls()).toHaveLength(1);
    expect(r.providerAttempts).toContain('FIRECRAWL');
  });
  it('makes no paid call with the opt-in but no key', async () => {
    vi.stubEnv('FIRECRAWL_API_KEY', '');
    await discoverBusinessAssetsFreeFirst({ websiteUrl: site(), allowPaidFallback: true });
    expect(paidCalls()).toHaveLength(0);
  });
});
