// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

vi.mock('../../video-pages/LandingPagePicker', () => ({ useLandingPagePicker: () => ({ open: vi.fn(), openMyPages: () => {} }) }));

import GoAiStudio from '../GoAiStudio';
import { setActiveClient } from '../svStudio/modelRegistry';

const json = (body, init = {}) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' }, ...init });

const LIST = [
  { name: 'demo-image', group_of: 'image', category: 'Text to Image', cost: 0.04, endpoint_url: 'demo-image', description: 'A demo image model' },
  { name: 'demo-video', group_of: 'video', category: 'Text to Video', cost: 0.5, endpoint_url: 'demo-video' },
];
const DETAIL = {
  'demo-image': { name: 'demo-image', required_fields: ['prompt'], input_schema: { schemas: { input_data: { properties: {
    prompt: { type: 'string' }, aspect_ratio: { type: 'string', enum: ['1:1', '16:9'], default: '1:1' },
  } } } } },
  'demo-video': { name: 'demo-video', required_fields: ['prompt'], input_schema: { schemas: { input_data: { properties: { prompt: { type: 'string' } } } } } },
};

let calls;
let overrides;
function mockApi() {
  calls = [];
  vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
    const path = String(url);
    calls.push({ path, init });
    if (overrides[path]) return overrides[path](init);
    if (path === '/api/v1/models') return json({ models: LIST });
    const m = path.match(/^\/api\/v1\/models\/([^/]+)$/);
    if (m) return json(DETAIL[m[1]]);
    if (path.endsWith('/estimate-cost')) return json({ cost: 0.07 });
    if (path === '/api/v1/account/balance') return json({ balance: 12.5 });
    if (path.startsWith('/api/v1/history')) return json({ items: [], next_cursor: null });
    return json({ error: 'not mocked' }, { status: 404 });
  }));
}

beforeEach(() => { overrides = {}; mockApi(); localStorage.clear(); });
afterEach(() => { cleanup(); setActiveClient(null); vi.unstubAllGlobals(); });

const bar = () => screen.getByPlaceholderText('Enter your prompt here...');
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });

describe('GO AI Studio keys', () => {
  it('asks for a key when there is none, makes no requests, and opens the app key modal', () => {
    const onRequestApiKey = vi.fn();
    render(<GoAiStudio apiKey="" onRequestApiKey={onRequestApiKey} />);
    expect(screen.getByText('Connect your MuAPI key')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add API key' }));
    expect(onRequestApiKey).toHaveBeenCalled();
    expect(calls).toHaveLength(0);
  });

  it('shows the key-rejected banner with an Update key button when MuAPI refuses the key', async () => {
    overrides['/api/v1/models'] = () => json({ error: 'Unauthorized' }, { status: 401 });
    const onRequestApiKey = vi.fn();
    render(<GoAiStudio apiKey="bad" onRequestApiKey={onRequestApiKey} />);
    await settle();
    expect(screen.getAllByRole('alert').map((a) => a.textContent).join(' ')).toContain('Your MuAPI key was rejected');
    fireEvent.click(screen.getByRole('button', { name: 'Update key' }));
    expect(onRequestApiKey).toHaveBeenCalled();
  });
});

describe('GO AI Studio', () => {
  it('loads the catalog, the first model of the mode, the balance and the cost estimate', async () => {
    render(<GoAiStudio apiKey="k" />);
    await settle();
    expect(screen.getByRole('button', { name: /demo-image/ })).toBeInTheDocument();
    expect(screen.getByText('$12.50')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('~$0.07')).toBeInTheDocument());
    const sent = calls.find((c) => c.path === '/api/v1/models');
    expect(new Headers(sent.init.headers).get('x-api-key')).toBe('k');
  });

  it('switches mode and shows that mode\'s models', async () => {
    render(<GoAiStudio apiKey="k" />);
    await settle();
    const rail = () => within(screen.getByRole('navigation', { name: 'Studio modes' }));
    fireEvent.click(rail().getByRole('button', { name: /^Video/ }));
    await settle();
    expect(screen.getByRole('button', { name: /demo-video/ })).toBeInTheDocument();
    fireEvent.click(rail().getByRole('button', { name: /^3D/ }));
    await settle();
    expect(screen.getByText(/No models are available in this category yet/)).toBeInTheDocument();
  });

  it('does not submit when Enter confirms an IME candidate, but does on a plain Enter', async () => {
    overrides['/api/v1/demo-image'] = () => json({ request_id: 'req-ime' });
    render(<GoAiStudio apiKey="k" />);
    await settle();
    fireEvent.change(bar(), { target: { value: 'a cat' } });
    fireEvent.keyDown(bar(), { key: 'Enter', isComposing: true });
    await settle();
    expect(calls.some((c) => c.path === '/api/v1/demo-image')).toBe(false);
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await settle();
    expect(calls.some((c) => c.path === '/api/v1/demo-image')).toBe(true);
  });

  it('asks for a prompt when the bar is empty, and does not submit', async () => {
    render(<GoAiStudio apiKey="k" />);
    await settle();
    fireEvent.click(screen.getAllByRole('button', { name: 'Generate' }).at(-1));
    await settle();
    expect(screen.getByRole('status')).toHaveTextContent('Enter a prompt first.');
    expect(calls.some((c) => c.path === '/api/v1/demo-image')).toBe(false);
  });

  it('generates from the prompt bar, shows the result card and refreshes the balance', async () => {
    overrides['/api/v1/demo-image'] = () => json({ request_id: 'req-9' });
    overrides['/api/v1/predictions/req-9/result'] = () => json({ status: 'completed', outputs: ['https://cdn.example.com/dog.png'] });
    render(<GoAiStudio apiKey="k" />);
    await settle();
    fireEvent.change(bar(), { target: { value: 'a happy dog' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Generate' }).at(-1));
    await waitFor(() => expect(document.querySelector('.generation-card-preview img')).not.toBeNull(), { timeout: 5000 });
    expect(document.querySelector('.generation-card-preview img').getAttribute('src')).toBe('https://cdn.example.com/dog.png');
    expect(bar()).toHaveValue('');
    const submit = calls.find((c) => c.path === '/api/v1/demo-image');
    expect(JSON.parse(submit.init.body)).toEqual({ prompt: 'a happy dog', aspect_ratio: '1:1' });
    expect(calls.filter((c) => c.path === '/api/v1/account/balance').length).toBeGreaterThan(1);
  });

  it('keeps the prompt and shows the error when MuAPI refuses the request', async () => {
    overrides['/api/v1/demo-image'] = () => json({ detail: 'Insufficient balance' }, { status: 402 });
    render(<GoAiStudio apiKey="k" />);
    await settle();
    fireEvent.change(bar(), { target: { value: 'a cat' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Generate' }).at(-1));
    await waitFor(() => expect(screen.getByText('Insufficient balance')).toBeInTheDocument(), { timeout: 5000 });
    expect(bar()).toHaveValue('a cat');
  });

  it('lists the account history and remembers a removed card', async () => {
    overrides['/api/v1/history?limit=30'] = () => json({ items: [
      { request_id: 'h1', model: 'demo-image', status: 'completed', created_at: '2026-12-01T10:00:00Z', output: { inputs: { prompt: 'old cat' }, outputs: ['https://cdn.example.com/cat.png'] } },
    ], next_cursor: null });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { unmount } = render(<GoAiStudio apiKey="k" />);
    await settle();
    expect(screen.getByText('old cat')).toBeInTheDocument();
    fireEvent.click(screen.getByTitle('Delete'));
    expect(screen.queryByText('old cat')).toBeNull();
    unmount();
    cleanup();
    render(<GoAiStudio apiKey="k" />);
    await settle();
    expect(screen.queryByText('old cat')).toBeNull();
  });
});
