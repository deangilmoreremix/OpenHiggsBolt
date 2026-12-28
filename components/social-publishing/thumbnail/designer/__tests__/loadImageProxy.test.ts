// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

const loadImageBlob = vi.fn();
vi.mock('@/shared/personalization/backgroundRemoval/loadImageBlob', () => ({ loadImageBlob: (u: string) => loadImageBlob(u) }));
vi.mock('@/src/shared/personalization/image-editor/imageEditApi', () => ({ editSmartVideoGoImage: vi.fn() }));

import { loadImage } from '../designerAssets';

class FakeImage {
  crossOrigin = '';
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  private s = '';
  set src(v: string) { this.s = v; queueMicrotask(() => { if (this.crossOrigin === 'anonymous' && /^https:/.test(v)) this.onerror?.(); else this.onload?.(); }); }
  get src() { return this.s; }
}

describe('a picture from a site that sends no CORS headers', () => {
  const realImage = window.Image; const realUrl = URL.createObjectURL;
  afterEach(() => { window.Image = realImage; URL.createObjectURL = realUrl; loadImageBlob.mockReset(); });
  const setup = () => { (window as unknown as { Image: unknown }).Image = FakeImage; URL.createObjectURL = () => 'blob:fake'; };

  it('is read as bytes through the download route instead of being refused', async () => {
    setup(); loadImageBlob.mockResolvedValue(new Blob(['x'], { type: 'image/png' }));
    const img = await loadImage('https://prospect.example/logo.png');
    expect(loadImageBlob).toHaveBeenCalledWith('https://prospect.example/logo.png');
    expect(img).toBeInstanceOf(FakeImage);
  });
  it('still refuses something that is not a picture, or cannot be fetched at all', async () => {
    setup();
    loadImageBlob.mockResolvedValueOnce(new Blob(['<html>'], { type: 'text/html' }));
    await expect(loadImage('https://prospect.example/page.html')).rejects.toThrow(/does not allow editing/);
    loadImageBlob.mockRejectedValueOnce(new Error('nope'));
    await expect(loadImage('https://prospect.example/gone.png')).rejects.toThrow(/does not allow editing/);
  });
});
