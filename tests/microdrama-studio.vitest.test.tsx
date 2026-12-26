// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import MicroDramaStudio from '../src/apps/microdrama/MicroDramaStudio';
import { scopedPersistKey } from 'studio/src/persistKey.js';
import { dramaSpecs, DRAMA_DEFAULT_MODEL } from 'studio/src/microdramaModels.js';
import { i2vModels } from 'studio/src/models.js';
import allowlist from '../apps/microdrama/gateway/models.json';
import { findHelp } from '../components/studio-tooltips/tooltipLayer';

const reply = (data: unknown, ok = true) => ({ ok, status: ok ? 200 : 503, json: async () => data });
const click = (selector: string) => fireEvent.click(document.querySelector(selector)!);
const pick = (btn: string, label: string) => { click(btn); fireEvent.click(screen.getAllByText(label).at(-1)!); };
const modelRows = () => [...document.querySelectorAll('button[aria-pressed]')].filter((r) => r.querySelector('span.tracking-tight'));
const rowName = (r: Element) => r.querySelector('span.tracking-tight')!.textContent!;
// The picker opens on the current model's provider; the first sidebar button shows all of them.
const openModels = () => { click('#md-model-btn'); fireEvent.click(document.querySelector('button[title="All providers"]')!); };
const chooseModel = (name: string) => { openModels(); fireEvent.click(modelRows().find((r) => rowName(r) === name)!); };
const type = (value: string) => fireEvent.change(document.querySelector('#md-prompt-textarea')!, { target: { value } });
const generate = () => screen.getByRole('button', { name: 'Generate' }) as HTMLButtonElement;

describe('AI Micro Drama screen', () => {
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

  it('starts on the cheap model and says a drama is at most 6 shots', () => {
    fetchMock.mockResolvedValue(reply({ job_id: 'a'.repeat(32) }));
    render(<MicroDramaStudio />);
    expect(findHelp(generate() as HTMLElement)?.entry.summary).toContain('6 shots');
    expect(document.body.textContent).toContain('up to 6 shots');
    type('a story');
    fireEvent.click(generate());
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ video_model: 'ltx-2-19b-image-to-video', clip_seconds: 5, aspect_ratio: '16:9' });
  });

  it('sends the chosen controls and shows the finished video', async () => {
    fetchMock.mockImplementation(async (_url, init) => reply(init?.method === 'POST'
      ? { job_id: 'a'.repeat(32) }
      : { status: 'completed', progress: 100, video_url: 'https://x/v.mp4' }));
    render(<MicroDramaStudio />);
    expect(generate().disabled).toBe(true);
    pick('#md-ratio-btn', '9:16');
    chooseModel('Kling v2.1 Master I2V');
    click('#md-advanced-btn');
    pick('#md-length-btn', '10s clips');
    type('two bakers');
    fireEvent.click(generate());
    await waitFor(() => expect(document.querySelector('video')?.getAttribute('src')).toBe('https://x/v.mp4'));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ idea: 'two bakers', aspect_ratio: '9:16', clip_seconds: 10, video_model: 'kling-v2.1-master-i2v' });
  });

  it('offers only image-to-video models in the shared picker and follows what the chosen one supports', async () => {
    fetchMock.mockResolvedValue(reply({ job_id: 'a'.repeat(32) }));
    render(<MicroDramaStudio />);
    expect(document.querySelector('#md-model-btn')!.textContent).toMatch(/ltx 2 19b/i);
    pick('#md-ratio-btn', '1:1');
    openModels();
    const names = modelRows().map(rowName);
    expect(names.length).toBeGreaterThan(50);
    expect(names.join('|')).not.toMatch(/reference|effects|first.?last|text.to.video/i);
    expect(screen.queryByText('Text to Video')).toBeNull();
    fireEvent.click(modelRows().find((r) => /^Veo ?3( Image.*)?$/.test(rowName(r)))!);
    expect(document.querySelector('#md-ratio-btn')!.textContent).toContain('16:9');
    click('#md-advanced-btn');
    expect(document.querySelector('#md-length-btn')!.textContent).toBe('Model length');
    type('a story');
    fireEvent.click(generate());
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ video_model: 'veo3-image-to-video', clip_seconds: null, aspect_ratio: '16:9' });
  });

  it('knows every offered model the same way the server does', () => {
    const offered = dramaSpecs(i2vModels);
    expect(offered[DRAMA_DEFAULT_MODEL]).toBeTruthy();
    type Spec = { endpoint: string; image_field: string; durations: number[]; aspects: string[] };
    for (const [id, spec] of Object.entries(offered) as [string, Spec][]) {
      const server = (allowlist as unknown as Record<string, Spec>)[id];
      expect(server, id).toBeTruthy();
      expect(server.endpoint).toBe(spec.endpoint);
      expect(server.image_field).toBe(spec.image_field);
      expect(server.durations).toEqual(expect.arrayContaining(spec.durations));
      expect(server.aspects).toEqual(expect.arrayContaining(spec.aspects));
    }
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
