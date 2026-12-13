import { describe, it, expect, afterEach } from 'vitest';
import { resolveJwksUrl } from '../_shared/clerkAuth.js';

const KEYS = ['CLERK_JWKS_URL', 'CLERK_ISSUER', 'CLERK_PUBLISHABLE_KEY', 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', 'VITE_CLERK_PUBLISHABLE_KEY', 'CLERK_SECRET_KEY'];
const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
const reset = () => KEYS.forEach((k) => { delete process.env[k]; });

afterEach(() => KEYS.forEach((k) => { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }));

describe('resolveJwksUrl hardening', () => {
  it('skips an explicit value that is not a real host and uses the next setting', () => {
    reset();
    process.env.CLERK_JWKS_URL = 'not-a-host';
    process.env.CLERK_ISSUER = 'https://clerk.example.com';
    expect(resolveJwksUrl()).toBe('https://clerk.example.com/.well-known/jwks.json');
  });

  it('rejects a host with a label that starts with a dash', () => {
    reset();
    process.env.CLERK_ISSUER = 'https://foo.-bar.com';
    expect(resolveJwksUrl()).toBeNull();
  });

  it('accepts an issuer given without a scheme or with a trailing slash', () => {
    reset();
    process.env.CLERK_ISSUER = 'clerk.example.com/';
    expect(resolveJwksUrl()).toBe('https://clerk.example.com/.well-known/jwks.json');
  });

  it('returns null when nothing usable is set', () => {
    reset();
    expect(resolveJwksUrl()).toBeNull();
  });
});
