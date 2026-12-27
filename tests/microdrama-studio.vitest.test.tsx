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
const generate = () => screen.getByRole('button', { name: 'Make my drama' }) as HTMLButtonElement;
const calls = (method: string, end: string) => (globalThis.fetch as any).mock.calls.filter(([url, init]: any[]) => (init?.method || 'GET') === method && url.endsWith(end));

describe('AI Micro Drama screen', () => {
  const fetchMock = vi.fn();
  beforeEach(() => { localStorage.clear(); fetchMock.mockReset(); fetchMock.mockResolvedValue(reply({ projects: [] })); vi.stubGlobal('fetch', fetchMock); });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it('gives every control its own hover help', () => {
    render(<MicroDramaStudio />);
    pick('#md-mode-btn', 'Script to Video');
    click('#md-advanced-btn');
    const controls = [...document.querySelectorAll('textarea, input, button[id^="md-"]'), generate()];
    expect(controls).toHaveLength(12);
    for (const c of controls) expect(findHelp(c as HTMLElement)?.entry.summary, c.id || c.textContent!).toBeTruthy();
  });

  it('sends the chosen controls and shows the finished video', async () => {
    fetchMock.mockImplementation(async (url, init) => reply(url.endsWith('/projects') ? { projects: [] } : init?.method === 'POST'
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
    expect(JSON.parse(calls('POST', '/jobs')[0][1].body)).toMatchObject({ idea: 'two bakers', aspect_ratio: '9:16', clip_seconds: 10, video_model: 'kling' });
  });

  const saved = () => localStorage.setItem(scopedPersistKey('microdrama_jobs_v1'), JSON.stringify(
    [{ id: 'b'.repeat(32), prompt: 'old drama', status: 'completed', progress: 100, video_url: 'https://x/expired.mp4' }]));

  it('refreshes the expired link of a saved drama', async () => {
    saved();
    fetchMock.mockResolvedValue(reply({ status: 'completed', progress: 100, video_url: 'https://x/fresh.mp4' }));
    render(<MicroDramaStudio />);
    await waitFor(() => expect(document.querySelector('video')?.getAttribute('src')).toBe('https://x/fresh.mp4'));
    expect(calls('GET', `/api/microdrama/jobs/${'b'.repeat(32)}`)).toHaveLength(1);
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

describe('AI Micro Drama step-by-step project', () => {
  const id = 'c'.repeat(32);
  const base = () => ({
    id, settings: { mode: 'idea2video', idea: 'two bakers', script: '', title: '', style: 'Cinematic', notes: '', aspect_ratio: '16:9', clip_seconds: 5, video_model: 'seedance' },
    story: 'Once', scenes: [{ id: 's1', title: 'Dawn', script: 'INT. BAKERY' }],
    assets: [{ id: 'a1', kind: 'character', name: 'Mo', description: 'baker', outfit: '', voice_id: '', image_url: null, status: 'failed', error: 'model said no' }],
    shots: [], export: { video_url: null, srt_url: null, skipped: [] }, task: { action: null, running: false, message: '', done: 0, total: 0, error: null },
  });
  const fetchMock = vi.fn();
  let project: any;
  beforeEach(() => {
    localStorage.clear();
    project = base();
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (url: string, init?: any) => {
      if (url.endsWith('/projects') && !init?.method) return reply({ projects: [{ id, title: 'Bakers', updated: 0 }] });
      if (url.endsWith('/estimate')) return reply({ total: 0.25, items: 1, unpriced: 0 });
      if (init?.method === 'PATCH') project = { ...project, ...JSON.parse(init.body) };
      if (url.endsWith('/actions')) project = { ...project, task: { ...project.task, running: true, message: 'Drawing', total: 1 } };
      return reply(project);
    });
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  const posted = (end: string) => fetchMock.mock.calls.filter(([url, init]) => url.endsWith(end) && init?.method);
  const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

  it('creates a project from the settings without running anything paid', async () => {
    render(<MicroDramaStudio />);
    type('two bakers');
    press('Step by step');
    await screen.findByDisplayValue('INT. BAKERY');
    expect(JSON.parse(posted('/projects')[0][1].body).settings).toMatchObject({ idea: 'two bakers', mode: 'idea2video', clip_seconds: 5 });
    expect(posted('/actions')).toHaveLength(0);
    expect(posted('/jobs')).toHaveLength(0);
  });

  it('saves an edit, shows the cost, and runs only after Confirm', async () => {
    render(<MicroDramaStudio />);
    fireEvent.click(await screen.findByText('Bakers'));
    await screen.findByDisplayValue('INT. BAKERY');
    press('Assets');
    screen.getByText('Failed: model said no');
    const name = screen.getByDisplayValue('Mo');
    fireEvent.change(name, { target: { value: 'Moe' } });
    fireEvent.blur(name);
    press('Make image');
    await screen.findByText('About $0.25 for 1 item');
    expect(posted('/actions')).toHaveLength(0);
    // The edit was saved before the cost was asked for.
    const order = fetchMock.mock.calls.map(([url, init]) => init?.method === 'PATCH' ? 'patch' : url.endsWith('/estimate') ? 'estimate' : '').filter(Boolean);
    expect(order).toEqual(['patch', 'estimate']);
    expect(JSON.parse(posted(id)[0][1].body).assets[0]).toMatchObject({ id: 'a1', name: 'Moe' });
    press('Confirm: Make image');
    await screen.findByText('Drawing 0/1');
    expect(JSON.parse(posted('/actions')[0][1].body)).toEqual({ action: 'images', ids: ['a1'] });
  });

  const openStoryboard = async () => {
    const shot = (n: number, frame: string | null) => ({ id: `h${n}`, scene_id: 's1', visual: `view ${n}`, motion: '', audio: '', speaker: '', dialogue: '', asset_ids: ['a1'], frame_url: frame, video_url: null, voice_url: null, lipsync_url: null, status: 'empty', error: null });
    project.shots = [shot(1, 'https://x/1.png'), shot(2, null)];
    render(<MicroDramaStudio />);
    fireEvent.click(await screen.findByText('Bakers'));
    await screen.findByDisplayValue('INT. BAKERY');
    press(/^Storyboard/);
  };
  const patched = () => JSON.parse(fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH').at(-1)![1].body).shots;

  it('shows storyboard progress, both views, completed ticks and Next step', async () => {
    await openStoryboard();
    screen.getByText('Storyboard progress: 1/2');
    expect(screen.getByRole('button', { name: /Script/, current: false }).hasAttribute('data-done')).toBe(true);
    screen.getByRole('button', { name: 'Drag to reorder shot 1' });
    press('▦ Cards');
    expect(screen.queryByRole('button', { name: 'Drag to reorder shot 1' })).toBeNull();
    press('More actions for shot 1');
    screen.getByRole('button', { name: 'Edit script' });
    press('Next step');
    screen.getByRole('button', { name: 'Make all missing clips' });
    expect(posted('/actions')).toHaveLength(0);
  });

  it('copies a shot without its media, and makes a frame only after Confirm', async () => {
    await openStoryboard();
    fireEvent.click(screen.getAllByRole('button', { name: 'Copy shot' })[0]);
    await waitFor(() => expect(patched()).toHaveLength(3));
    expect(patched()[1]).toEqual({ id: '', scene_id: 's1', visual: 'view 1', motion: '', audio: '', speaker: '', dialogue: '', asset_ids: ['a1'] });
    project.shots = project.shots.map((s: any, i: number) => ({ ...s, id: s.id || `n${i}`, asset_ids: s.asset_ids || [] }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Make frame' })[0]);
    await screen.findByText('About $0.25 for 1 item');
    expect(posted('/actions')).toHaveLength(0);
    press('Confirm: Make frame');
    await screen.findByText('Drawing 0/1');
  });
});
