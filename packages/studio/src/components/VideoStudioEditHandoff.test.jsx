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

async function openWith(saved) {
  vi.useFakeTimers();
  localStorage.setItem(KEY, JSON.stringify(saved));
  stageEditVideo('video', { url: NEW, prompt: 'clip' });
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  await act(async () => { root.render(<VideoStudio apiKey="fake-key" />); });
  // Two steps: React applies the hand-off when the first act ends, then the debounced save runs in the second.
  await act(async () => { await vi.advanceTimersByTimeAsync(10); });
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  const state = JSON.parse(localStorage.getItem(KEY));
  act(() => root.unmount());
  return state;
}

describe('VideoStudio "Edit video" hand-off', () => {
  it('replaces the saved video of a single-video model', async () => {
    const state = await openWith({ v2vMode: true, selectedModel: 'video-watermark-remover', uploadedVideoUrls: [OLD] });
    expect(state.uploadedVideoUrls).toEqual([NEW]);
  });

  it('leaves a workflow, which reads its own media slots', async () => {
    const state = await openWith({ selectedModel: 'gemini-omni-video-edit', selectedWorkflowId: 'edit_video' });
    expect(state.selectedWorkflowId).toBeNull();
    expect(state.selectedModel).toBe('video-watermark-remover');
    expect(state.uploadedVideoUrls).toEqual([NEW]);
  });
});
