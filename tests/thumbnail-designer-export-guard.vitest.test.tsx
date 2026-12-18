// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import React from 'react';

const mocks = vi.hoisted(() => ({ exportProject: vi.fn(), release: null as null | (() => void) }));
vi.mock('@/components/social-publishing/thumbnail/designer/exportImage', async (orig) => {
  const real = await orig<typeof import('@/components/social-publishing/thumbnail/designer/exportImage')>();
  return { ...real, exportProject: (...a: unknown[]) => mocks.exportProject(...a) };
});
vi.mock('@/components/social-publishing/thumbnail/designer/designerAssets', async (orig) => {
  const real = await orig<typeof import('@/components/social-publishing/thumbnail/designer/designerAssets')>();
  return {
    ...real,
    loadImage: (src: string) => {
      if (src.includes('BAD')) return Promise.reject(new Error('Could not load that picture.'));
      if (src.includes('SLOW')) return new Promise((res) => { mocks.release = () => res({ naturalWidth: 400, naturalHeight: 200, width: 400, height: 200 }); });
      return Promise.resolve({ naturalWidth: 400, naturalHeight: 200, width: 400, height: 200 });
    },
  };
});

import ThumbnailDesigner from '@/components/social-publishing/thumbnail/designer/ThumbnailDesigner';

beforeAll(() => {
  const ctx: any = new Proxy({}, { get(_t, key: string) { if (key === 'measureText') return (t: string) => ({ width: t.length * 10 }); if (key === 'createLinearGradient' || key === 'createRadialGradient' || key === 'createConicGradient') return () => ({ addColorStop() {} }); return () => {}; }, set() { return true; } });
  (HTMLCanvasElement.prototype as any).getContext = () => ctx;
});
beforeEach(() => {
  mocks.release = null;
  mocks.exportProject.mockReset();
  mocks.exportProject.mockResolvedValue({ blob: new Blob(['x'], { type: 'image/png' }), type: 'image/png', width: 1280, height: 720, dataUrl: 'data:image/png;base64,eA==', scaledDown: false, fontFallback: [] });
});
afterEach(cleanup);

const exportBtn = () => screen.getByRole('button', { name: /Use this thumbnail/ });

// A new design opens on the layouts (Personalize) tab; these tests work in the Layers tab.
const renderOnLayers = (ui: React.ReactElement) => {
  const r = render(ui);
  const tab = screen.queryByRole('tab', { name: /Layers/ });
  if (tab) fireEvent.click(tab);
  return r;
};

describe('export waits for the pictures it needs', () => {
  it('does not export while the background is still loading, then exports once it is ready', async () => {
    const onDone = vi.fn();
    renderOnLayers(<ThumbnailDesigner backgroundImageUrl="data:image/png;base64,SLOW" aspectRatio="16:9" onDone={onDone} />);
    fireEvent.click(exportBtn());
    await screen.findByText(/Wait for the pictures to finish loading/);
    expect(mocks.exportProject).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    mocks.release!();
    await waitFor(() => expect(mocks.release).not.toBeNull());
    await new Promise((r) => setTimeout(r, 0));
    fireEvent.click(exportBtn());
    await waitFor(() => expect(onDone).toHaveBeenCalled());
  });

  it('refuses to export when a picture failed to load', async () => {
    const onDone = vi.fn();
    renderOnLayers(<ThumbnailDesigner backgroundImageUrl="data:image/png;base64,BAD" aspectRatio="16:9" onDone={onDone} />);
    await new Promise((r) => setTimeout(r, 20)); // the load rejects
    fireEvent.click(exportBtn());
    await screen.findByText(/failed to load/);
    expect(mocks.exportProject).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe('designer lifecycle and stale state', () => {
  it('still loads pictures and exports under React StrictMode (effects run, clean up and run again)', async () => {
    const onDone = vi.fn();
    render(<React.StrictMode><ThumbnailDesigner backgroundImageUrl="data:image/png;base64,GOOD" aspectRatio="16:9" onDone={onDone} /></React.StrictMode>);
    await new Promise((r) => setTimeout(r, 20));
    fireEvent.click(exportBtn());
    await waitFor(() => expect(onDone).toHaveBeenCalled());
  });

  it('discards an export that finishes after the designer unmounted (no onDone)', async () => {
    const onDone = vi.fn();
    let finish!: () => void;
    const result = { blob: new Blob(['x'], { type: 'image/png' }), type: 'image/png', width: 1280, height: 720, dataUrl: 'data:image/png;base64,eA==', scaledDown: false, fontFallback: [] };
    mocks.exportProject.mockImplementation(() => new Promise((res) => { finish = () => res(result); }));
    const { unmount } = renderOnLayers(<ThumbnailDesigner backgroundImageUrl="data:image/png;base64,GOOD" aspectRatio="16:9" onDone={onDone} />);
    await new Promise((r) => setTimeout(r, 20));
    fireEvent.click(exportBtn());
    await waitFor(() => expect(mocks.exportProject).toHaveBeenCalled());
    unmount();
    finish();
    await new Promise((r) => setTimeout(r, 20));
    expect(onDone).not.toHaveBeenCalled();
  });

  it('forgets a load error once its picture is no longer part of the design', async () => {
    renderOnLayers(<ThumbnailDesigner backgroundImageUrl="data:image/png;base64,BAD" aspectRatio="16:9" onDone={vi.fn()} />);
    await new Promise((r) => setTimeout(r, 20));
    fireEvent.click(screen.getByRole('tab', { name: /Checks/ }));
    await screen.findByText('Could not load that picture.');
    fireEvent.click(screen.getByRole('tab', { name: /Background/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Solid' }));
    fireEvent.click(screen.getByRole('tab', { name: /Checks/ }));
    expect(screen.queryByText('Could not load that picture.')).toBeNull();
  });
});
