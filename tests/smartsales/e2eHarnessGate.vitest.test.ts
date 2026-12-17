import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { matchesRule, parseNetlifyHeaders } from '../../e2e/helpers/prodStack';

const toml = readFileSync('netlify.toml', 'utf8');
const nextConfig = readFileSync('next.config.mjs', 'utf8');

describe('test-only e2e harness page stays out of production', () => {
  it('netlify.toml never sets SMARTSALES_E2E_HARNESS', () => { expect(toml).not.toMatch(/SMARTSALES_E2E_HARNESS/); });
  it('next.config inlines it as an empty string unless it is exactly "1"', () => {
    expect(nextConfig).toMatch(/SMARTSALES_E2E_HARNESS: process\.env\.SMARTSALES_E2E_HARNESS === '1' \? '1' : ''/);
  });
  it('the page and its gate 404 / render nothing without the flag', () => {
    expect(readFileSync('app/demos/e2e-smartsales/page.tsx', 'utf8')).toMatch(/!== '1'\) notFound\(\)/);
    expect(readFileSync('app/demos/e2e-smartsales/E2EGate.tsx', 'utf8')).toMatch(/=== '1' \? dynamic\(.*: \(\) => null/);
  });
});

describe('/smartsales-ort/ delivery rules in netlify.toml', () => {
  const rules = parseNetlifyHeaders(toml);
  const headers = (p: string) => Object.assign({}, ...rules.filter((r) => matchesRule(r.for, p)).map((r) => r.values));
  it('runtime files get a one-year immutable cache and the site CSP still applies', () => {
    const h = headers('/smartsales-ort/1.22.0/ort-wasm-simd-threaded.jsep.wasm');
    expect(h['Cache-Control']).toBe('public, max-age=31536000, immutable');
    expect(h['Content-Security-Policy']).toMatch(/worker-src 'self' blob:/);
  });
  it('nothing else is made immutable by that rule, and no redirect swallows /smartsales-ort or /_next', () => {
    expect(headers('/_next/static/a.js')['Cache-Control']).toBeUndefined();
    expect(toml).not.toMatch(/from = "\/(\*|_next|smartsales-ort)/);
  });
  it('CSP lets model hosts through for connect-src (Hugging Face + its CDN hosts) and does not need the jsDelivr CDN for SmartSales', () => {
    const csp = headers('/x')['Content-Security-Policy'];
    expect(csp).toMatch(/connect-src[^;]*https:\/\/huggingface\.co/);
    expect(csp).toMatch(/connect-src[^;]*https:\/\/\*\.hf\.co/);
  });
});
