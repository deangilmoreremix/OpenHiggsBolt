import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isChunkLoadError, reloadOnceForChunkError } from '../lib/reloadOnChunkError';

describe('isChunkLoadError', () => {
  it('recognises failed script downloads across browsers', () => {
    expect(isChunkLoadError({ name: 'ChunkLoadError', message: 'x' })).toBe(true);
    expect(isChunkLoadError(new Error('Loading chunk 2809 failed.\n(error: https://x/_next/static/chunks/2809.js)'))).toBe(true);
    expect(isChunkLoadError(new Error('Failed to fetch dynamically imported module: https://x/a.js'))).toBe(true);
    expect(isChunkLoadError(new Error('error loading dynamically imported module'))).toBe(true);
    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new Error("Refused to execute script from 'https://x/a.js' because its MIME type ('text/plain') is not executable"))).toBe(true);
    expect(isChunkLoadError(new Error('A bad HTTP response code (502) was received when fetching the script.'))).toBe(true);
  });

  it('ignores ordinary errors and empty values', () => {
    expect(isChunkLoadError(new Error("Refused to execute script from 'https://x/a.js' because it violates the following Content Security Policy directive"))).toBe(false);
    expect(isChunkLoadError(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBe(false);
    expect(isChunkLoadError(new Error('Network request failed'))).toBe(false);
    expect(isChunkLoadError({ message: 42 })).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
    expect(isChunkLoadError(undefined)).toBe(false);
  });
});

describe('reloadOnceForChunkError', () => {
  let store: Record<string, string>;
  let reload: ReturnType<typeof vi.fn>;
  const chunkError = new Error('Loading chunk 99 failed.');

  beforeEach(() => {
    store = {};
    reload = vi.fn();
    vi.stubGlobal('window', {
      sessionStorage: {
        getItem: (k: string) => (k in store ? store[k] : null),
        setItem: (k: string, v: string) => { store[k] = v; },
      },
      location: { reload },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('reloads once for a script-download error', () => {
    expect(reloadOnceForChunkError(chunkError, 1_000_000)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does not reload for other errors', () => {
    expect(reloadOnceForChunkError(new Error('boom'), 1_000_000)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it('does not loop: a second failure inside the cooldown shows the error screen instead', () => {
    expect(reloadOnceForChunkError(chunkError, 1_000_000)).toBe(true);
    expect(reloadOnceForChunkError(chunkError, 1_030_000)).toBe(false);
    expect(reloadOnceForChunkError(chunkError, 1_290_000)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads again after the cooldown has passed', () => {
    expect(reloadOnceForChunkError(chunkError, 1_000_000)).toBe(true);
    expect(reloadOnceForChunkError(chunkError, 1_301_000)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('does not reload when sessionStorage is unavailable, since it cannot remember it already did', () => {
    vi.stubGlobal('window', {
      get sessionStorage(): never { throw new Error('denied'); },
      location: { reload },
    });
    expect(reloadOnceForChunkError(chunkError, 1_000_000)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
