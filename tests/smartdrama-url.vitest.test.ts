// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { smartdramaUrl } from '../lib/smartdramaUrl';
import nextConfig from '../next.config.mjs';

const redirected = async () => (await nextConfig.redirects!()).filter((r) => r.source.startsWith('/studio/microdrama'));

describe('standalone SmartDrama link', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('redirects the old routes to an https address', async () => {
    vi.stubEnv('NEXT_PUBLIC_SMARTDRAMA_URL', 'https://microdrama.go.smartvid.app');
    expect((await redirected()).map((r) => r.destination)).toEqual(Array(2).fill('https://microdrama.go.smartvid.app/'));
  });

  it('changes nothing when the setting is empty or not https', async () => {
    for (const value of ['', 'http://microdrama.go.smartvid.app', 'microdrama.go.smartvid.app']) {
      vi.stubEnv('NEXT_PUBLIC_SMARTDRAMA_URL', value);
      expect(smartdramaUrl()).toBe('');
      expect(await redirected()).toEqual([]);
    }
  });
});
