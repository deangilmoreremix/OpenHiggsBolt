import { describe, it, expect, vi } from 'vitest';
import { isHlsUrl, attachHls } from '../puck/hlsSource.js';

const fakeHls = (supported = true) => {
  const handlers = {}; const inst = { on: vi.fn((e, f) => { handlers[e] = f; }), loadSource: vi.fn(), attachMedia: vi.fn(), destroy: vi.fn(), startLoad: vi.fn(), recoverMediaError: vi.fn() };
  const H = vi.fn(() => inst); H.isSupported = () => supported; H.Events = { ERROR: 'err' }; H.ErrorTypes = { NETWORK_ERROR: 'net', MEDIA_ERROR: 'media' };
  return { H, inst, handlers, load: async () => ({ default: H }) };
};
const video = (native = false) => ({ canPlayType: (t) => (native && /mpegurl/.test(t) ? 'maybe' : ''), removeAttribute: vi.fn(), src: '' });
const URL_ = 'https://x.supabase.co/storage/v1/object/public/v/index.m3u8';

describe('HLS source', () => {
  it('recognises playlists, with or without a query', () => {
    expect(isHlsUrl(URL_)).toBe(true); expect(isHlsUrl(`${URL_}?t=1`)).toBe(true);
    expect(isHlsUrl('https://x.test/a.mp4')).toBe(false); expect(isHlsUrl('')).toBe(false);
  });
  it('lets Safari play it natively and never loads hls.js', async () => {
    const load = vi.fn(); const v = video(true);
    const r = await attachHls(v, URL_, { load });
    expect(r.mode).toBe('native'); expect(v.src).toBe(URL_); expect(load).not.toHaveBeenCalled();
  });
  it('uses hls.js elsewhere, and cleans up', async () => {
    const f = fakeHls(); const v = video();
    const r = await attachHls(v, URL_, { load: f.load });
    expect(r.mode).toBe('hls'); expect(f.inst.loadSource).toHaveBeenCalledWith(URL_); expect(f.inst.attachMedia).toHaveBeenCalledWith(v);
    r.destroy(); expect(f.inst.destroy).toHaveBeenCalled();
  });
  it('reports an unsupported browser, a failed library load, and an http link, without touching the video', async () => {
    const errs = [];
    expect((await attachHls(video(), URL_, { load: fakeHls(false).load, onError: (m) => errs.push(m) })).mode).toBe('unsupported');
    expect((await attachHls(video(), URL_, { load: async () => { throw new Error('x'); }, onError: (m) => errs.push(m) })).mode).toBe('unsupported');
    expect((await attachHls(video(), URL_.replace('https', 'http'), { load: fakeHls().load })).mode).toBe('unsupported');
    expect(errs.length).toBe(2);
  });
  it('retries a network error once, recovers a media error, and reports a fatal one', async () => {
    const f = fakeHls(); const errs = [];
    await attachHls(video(), URL_, { load: f.load, onError: (m) => errs.push(m) });
    f.handlers.err('e', { fatal: false, type: 'net' }); expect(f.inst.startLoad).not.toHaveBeenCalled();
    f.handlers.err('e', { fatal: true, type: 'net' }); expect(f.inst.startLoad).toHaveBeenCalled();
    f.handlers.err('e', { fatal: true, type: 'media' }); expect(f.inst.recoverMediaError).toHaveBeenCalled();
    f.handlers.err('e', { fatal: true, type: 'net' }); expect(errs).toEqual(['This video could not be played.']);   // the second failed load is reported, not retried again
    errs.length = 0;
    const g = fakeHls(); await attachHls(video(), URL_, { load: g.load, onError: (m) => errs.push(m) });
    g.handlers.err('e', { fatal: true, type: 'net', details: 'manifestLoadError' }); expect(g.inst.startLoad).not.toHaveBeenCalled(); expect(errs).toEqual(['This video could not be played.']);   // a missing playlist is reported at once
    errs.length = 0;
    f.handlers.err('e', { fatal: true, type: 'other' }); expect(errs).toEqual(['This video could not be played.']); expect(f.inst.destroy).toHaveBeenCalled();
  });
});
