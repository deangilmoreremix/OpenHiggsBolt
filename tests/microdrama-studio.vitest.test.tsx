// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import MicroDramaStudio from '../src/apps/microdrama/MicroDramaStudio';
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
});
