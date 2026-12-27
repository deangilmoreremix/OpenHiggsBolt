// @vitest-environment jsdom
// "Edit video" from the Library must land in the input that Generate actually uses.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import VideoStudio from './VideoStudio.jsx';
import { stageEditVideo } from '../editHandoff';
import { scopedPersistKey } from '../persistKey.js';

const KEY = scopedPersistKey('hg_video_studio_persistent', 'fake-key');
const NEW = 'https://cdn.example.com/new.mp4';
const OLD = 'https://cdn.example.com/old.mp4';

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
});
afterEach(() => { vi.useRealTimers(); localStorage.clear(); sessionStorage.clear(); document.body.innerHTML = ''; });

// firstKey '' renders before the account key is known, then supplies it.
async function openWith(saved, extra = {}, firstKey = 'fake-key') {
  vi.useFakeTimers();
  if (saved) localStorage.setItem(KEY, JSON.stringify(saved));
  stageEditVideo('video', { url: NEW, prompt: 'clip', ...extra });
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  // Two steps: React applies the hand-off when the first act ends, then the debounced save runs in the second.
  const settle = async () => {
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  };
  await act(async () => { root.render(<VideoStudio apiKey={firstKey} />); });
  await settle();
  if (firstKey !== 'fake-key') {
    await act(async () => { root.render(<VideoStudio apiKey="fake-key" />); });
    await settle();
  }
  const state = JSON.parse(localStorage.getItem(KEY));
  act(() => root.unmount());
  return state;
}

describe('VideoStudio "Edit video" hand-off', () => {
  it('replaces the saved video of a single-video model', async () => {
    const state = await openWith({ v2vMode: true, selectedModel: 'video-watermark-remover', uploadedVideoUrls: [OLD] });
    expect(state.uploadedVideoUrls).toEqual([NEW]);
  });

  it('puts the Library prompt over the saved draft on Regenerate', async () => {
    const state = await openWith(
      { v2vMode: true, selectedModel: 'video-watermark-remover', uploadedVideoUrls: [OLD], prompt: 'saved draft' },
      { regenerate: true, aspectRatio: '9:16' },
    );
    expect(state).toMatchObject({ prompt: 'clip', selectedAr: '9:16', v2vMode: false });
  });

  it('keeps the chosen video when the account key arrives after the studio opened', async () => {
    localStorage.setItem(KEY, JSON.stringify({ v2vMode: true, selectedModel: 'video-watermark-remover', uploadedVideoUrls: [OLD] }));
    const state = await openWith(null, {}, '');
    expect(state.uploadedVideoUrls).toEqual([NEW]);
  });

  it('leaves a workflow, which reads its own media slots', async () => {
    const state = await openWith({ selectedModel: 'gemini-omni-video-edit', selectedWorkflowId: 'edit_video' });
    expect(state.selectedWorkflowId).toBeNull();
    expect(state.selectedModel).toBe('video-watermark-remover');
    expect(state.uploadedVideoUrls).toEqual([NEW]);
  });
});
