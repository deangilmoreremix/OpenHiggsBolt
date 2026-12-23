// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import MicroDramaStudio from '../src/apps/microdrama/MicroDramaStudio';
import { scopedPersistKey } from 'studio/src/persistKey.js';
import { findHelp } from '../components/studio-tooltips/tooltipLayer';

const reply = (data: unknown, ok = true) => ({ ok, status: ok ? 200 : 503, json: async () => data });
const click = (selector: string) => fireEvent.click(document.querySelector(selector)!);
const pick = (btn: string, label: string) => { click(btn); fireEvent.click(screen.getAllByText(label).at(-1)!); };
const type = (value: string) => fireEvent.change(document.querySelector('#md-prompt-textarea')!, { target: { value } });
const generate = () => screen.getByRole('button', { name: 'Generate' }) as HTMLButtonElement;

describe('MicroDrama Studio screen', () => {
  const fetchMock = vi.fn();
  beforeEach(() => { localStorage.clear(); fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it('gives every control its own hover help', () => {
    render(<MicroDramaStudio />);
    pick('#md-mode-btn', 'Script to Video');
    click('#md-advanced-btn');
    const controls = [...document.querySelectorAll('textarea, input, button[id^="md-"]'), generate()];
    expect(controls).toHaveLength(11);
    for (const c of controls) expect(findHelp(c as HTMLElement)?.entry.summary, c.id || c.textContent!).toBeTruthy();
  });

  it('sends the chosen controls and shows the finished video', async () => {
    fetchMock.mockImplementation(async (_url, init) => reply(init?.method === 'POST'
      ? { job_id: 'a'.repeat(32) }
      : { status: 'completed', progress: 100, video_url: 'https://x/v.mp4' }));
    render(<MicroDramaStudio />);
    expect(generate().disabled).toBe(true);
    pick('#md-ratio-btn', '9:16');
    click('#md-advanced-btn');
    pick('#md-length-btn', '10s clips');
    pick('#md-model-btn', 'Kling 2.1 Master');
    type('two bakers');
    fireEvent.click(generate());
    await waitFor(() => expect(document.querySelector('video')?.getAttribute('src')).toBe('https://x/v.mp4'));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ idea: 'two bakers', aspect_ratio: '9:16', clip_seconds: 10, video_model: 'kling' });
  });

  const saved = () => localStorage.setItem(scopedPersistKey('microdrama_jobs_v1'), JSON.stringify(
    [{ id: 'b'.repeat(32), prompt: 'old drama', status: 'completed', progress: 100, video_url: 'https://x/expired.mp4' }]));

  it('refreshes the expired link of a saved drama', async () => {
    saved();
    fetchMock.mockResolvedValue(reply({ status: 'completed', progress: 100, video_url: 'https://x/fresh.mp4' }));
    render(<MicroDramaStudio />);
    await waitFor(() => expect(document.querySelector('video')?.getAttribute('src')).toBe('https://x/fresh.mp4'));
    expect(fetchMock.mock.calls[0][0]).toBe(`/api/microdrama/jobs/${'b'.repeat(32)}`);
  });

  it('says so when a saved drama is gone from the server', async () => {
    saved();
    fetchMock.mockResolvedValue({ ok: false, status: 404, json: async () => ({ error: 'Job not found' }) });
    render(<MicroDramaStudio />);
    await screen.findByText('This video is no longer on the server');
    expect(document.querySelector('video')).toBeNull();
    expect(screen.queryByText('Download')).toBeNull();
  });

  it('replaces a player that cannot load with a plain message', async () => {
    saved();
    fetchMock.mockResolvedValue(reply({ error: 'down' }, false));
    render(<MicroDramaStudio />);
    fireEvent.error(document.querySelector('video')!);
    screen.getByText('This video could not be loaded. Reload the page to try again.');
    expect(screen.queryByText('Download')).toBeNull();
    expect(document.querySelector('video')).toBeNull();
  });
});
