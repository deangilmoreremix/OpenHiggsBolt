// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('../../video-pages/LandingPagePicker', () => ({ useLandingPagePicker: () => ({ open: vi.fn(), openMyPages: () => {} }) }));

import GoAiStudio from '../GoAiStudio';
import DynamicModelForm from '../DynamicModelForm';
import { setActiveClient } from '../svStudio/modelRegistry';

const json = (body, init = {}) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' }, ...init });
const LIST = [{ name: 'demo-image', group_of: 'image', category: 'Text to Image', cost: 0.04, endpoint_url: 'demo-image' }];
const DETAIL = {
  name: 'demo-image', required_fields: ['prompt', 'mode'],
  input_schema: { schemas: { input_data: { properties: {
    prompt: { type: 'string' },
    mode: { type: 'string', enum: ['lite', 'pro'], default: 'lite' },
    dialogue: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' } } } },
  } } } },
};

let calls;
let overrides;
beforeEach(() => {
  overrides = {};
  calls = [];
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
    const path = String(url);
    calls.push(path);
    if (overrides[path]) return overrides[path](init);
    if (path === '/api/v1/models') return json({ models: LIST });
    if (path === '/api/v1/models/demo-image') return json(DETAIL);
    if (path.endsWith('/estimate-cost')) return json({ cost: 0.04 });
    if (path === '/api/v1/account/balance') return json({ balance: 5 });
    if (path.split('?')[0] === '/api/v1/history' && overrides['/api/v1/history']) return overrides['/api/v1/history'](init);
    if (path.startsWith('/api/v1/history')) return json({ items: [], next_cursor: null });
    return json({ error: 'not mocked' }, { status: 404 });
  }));
});
afterEach(() => { cleanup(); setActiveClient(null); vi.unstubAllGlobals(); });

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });
const bar = () => screen.getByPlaceholderText('Enter your prompt here...');

describe('one paid run at a time', () => {
  it('locks both Generate buttons while a run from the prompt bar is in flight', async () => {
    let release;
    overrides['/api/v1/demo-image'] = () => new Promise((resolve) => { release = () => resolve(json({ request_id: 'req-1' })); });
    overrides['/api/v1/predictions/req-1/result'] = () => json({ status: 'completed', outputs: ['https://cdn.example.com/a.png'] });
    render(<GoAiStudio apiKey="k" />);
    await settle();
    fireEvent.change(bar(), { target: { value: 'a dog' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Generate' }).at(-1));
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Generating...' })).toHaveLength(2));
    for (const b of screen.getAllByRole('button', { name: 'Generating...' })) expect(b).toBeDisabled();
    expect(calls.filter((p) => p === '/api/v1/demo-image')).toHaveLength(1);
    release();
    await waitFor(() => expect(document.querySelector('.generation-card-preview img')).not.toBeNull(), { timeout: 5000 });
  });
});

describe('switching the key', () => {
  it('drops this session\'s runs so Retry cannot resend them on the new account', async () => {
    overrides['/api/v1/demo-image'] = () => json({ request_id: 'req-2' });
    overrides['/api/v1/predictions/req-2/result'] = () => json({ status: 'completed', outputs: ['https://cdn.example.com/b.png'] });
    const { rerender } = render(<GoAiStudio apiKey="k1" />);
    await settle();
    fireEvent.change(bar(), { target: { value: 'a cat' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Generate' }).at(-1));
    await waitFor(() => expect(document.querySelector('.generation-card')).not.toBeNull(), { timeout: 5000 });
    rerender(<GoAiStudio apiKey="k2" />);
    await settle();
    expect(document.querySelector('.generation-card')).toBeNull();
    expect(screen.queryByTitle('Retry')).toBeNull();
  });
});

describe('Reset', () => {
  it('clears the JSON editor along with the other inputs', async () => {
    render(<GoAiStudio apiKey="k" />);
    await settle();
    fireEvent.click(await screen.findByRole('button', { name: /Advanced/ }));
    const box = screen.getByLabelText(/dialogue/i);
    fireEvent.change(box, { target: { value: '[{"text":"Hi"}]' } });
    expect(screen.getByLabelText(/dialogue/i)).toHaveValue('[{"text":"Hi"}]');
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByLabelText(/dialogue/i)).toHaveValue('');
  });
});

describe('a slow history reply from the previous key', () => {
  it('does not bring the old account\'s runs back after the key changed', async () => {
    let releaseOld;
    overrides['/api/v1/history'] = (init) => {
      const key = new Headers(init.headers).get('x-api-key');
      if (key === 'old') return new Promise((resolve) => { releaseOld = () => resolve(json({ items: [{ request_id: 'old-1', model: 'demo-image', status: 'completed', created_at: '2026-12-01T00:00:00Z', input: { prompt: 'old account prompt' }, output: { outputs: ['https://cdn.example.com/old.png'] } }], next_cursor: null })); });
      return json({ items: [], next_cursor: null });
    };
    const { rerender } = render(<GoAiStudio apiKey="old" />);
    await settle();
    rerender(<GoAiStudio apiKey="new" />);
    await settle();
    await act(async () => { releaseOld(); await new Promise((r) => setTimeout(r, 30)); });
    expect(screen.queryByText('old account prompt')).toBeNull();
    expect(document.querySelector('.generation-card')).toBeNull();
  });
});

describe('a running history row after a key change', () => {
  it('is never polled with the new key', async () => {
    overrides['/api/v1/history'] = (init) => {
      const key = new Headers(init.headers).get('x-api-key');
      if (key === 'old') return json({ items: [{ request_id: 'req-9', model: 'demo-image', status: 'processing', created_at: '2026-12-01T00:00:00Z', input: { prompt: 'still running' } }], next_cursor: null });
      return json({ items: [], next_cursor: null });
    };
    overrides['/api/v1/predictions/req-9/result'] = () => json({ status: 'processing' });
    const { rerender } = render(<GoAiStudio apiKey="old" />);
    await settle();
    rerender(<GoAiStudio apiKey="new" />);
    await settle();
    const keysThatPolled = vi.mocked(fetch).mock.calls
      .filter(([u]) => String(u).includes('/predictions/req-9/'))
      .map(([, init]) => new Headers(init?.headers).get('x-api-key'));
    expect(keysThatPolled).toContain('old');
    expect(keysThatPolled).not.toContain('new');
  });
});

describe('a late poll from the previous key for the same request id', () => {
  it('neither finishes the new account\'s row nor stops the new key\'s own wait', async () => {
    const row = { request_id: 'req-9', model: 'demo-image', status: 'processing', created_at: '2026-12-01T00:00:00Z', output: { inputs: { prompt: 'still running' } } };
    overrides['/api/v1/history'] = () => json({ items: [row], next_cursor: 'c2' });
    overrides['/api/v1/history?limit=30&cursor=c2'] = () => json({ items: [], next_cursor: null });
    let releaseOld;
    overrides['/api/v1/predictions/req-9/result'] = (init) => {
      const key = new Headers(init.headers).get('x-api-key');
      if (key === 'old') return new Promise((resolve) => { releaseOld = () => resolve(json({ status: 'completed', outputs: ['https://cdn.example.com/old-result.png'] })); });
      return json({ status: 'processing' });
    };
    const { rerender } = render(<GoAiStudio apiKey="old" />);
    await settle();
    rerender(<GoAiStudio apiKey="new" />);
    await settle();
    const pollsBefore = vi.mocked(fetch).mock.calls.filter(([u, init]) => String(u).includes('/predictions/req-9/') && new Headers(init?.headers).get('x-api-key') === 'new').length;
    expect(pollsBefore).toBeGreaterThan(0);
    await act(async () => { releaseOld(); await new Promise((r) => setTimeout(r, 30)); });
    // The old key's answer must not turn the new account's row into a finished one.
    expect(document.querySelector('img[src="https://cdn.example.com/old-result.png"]')).toBeNull();
    expect(screen.queryByText('still running')).not.toBeNull();
    // Loading another page re-runs the wait for rows that are still running: with the new key's marker intact, nothing starts again.
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /load more history/i })); await new Promise((r) => setTimeout(r, 30)); });
    const newPolls = vi.mocked(fetch).mock.calls.filter(([u, init]) => String(u).includes('/predictions/req-9/') && new Headers(init?.headers).get('x-api-key') === 'new').length;
    expect(newPolls).toBe(pollsBefore);
  });
});

describe('which prompt is sent', () => {
  const submitted = () => JSON.parse(vi.mocked(fetch).mock.calls.find(([u]) => String(u) === '/api/v1/demo-image')[1].body);
  const formPrompt = () => document.querySelector('.dynamic-form-fields textarea');

  it('the form\'s Generate button sends the form\'s prompt, not stale text in the bar', async () => {
    overrides['/api/v1/demo-image'] = () => json({ request_id: 'req-3' });
    overrides['/api/v1/predictions/req-3/result'] = () => json({ status: 'completed', outputs: ['https://cdn.example.com/c.png'] });
    render(<GoAiStudio apiKey="k" />);
    await settle();
    fireEvent.change(bar(), { target: { value: 'old bar text' } });
    fireEvent.change(formPrompt(), { target: { value: 'form text' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Generate' })[0]);
    await waitFor(() => expect(calls.includes('/api/v1/demo-image')).toBe(true), { timeout: 5000 });
    expect(submitted().prompt).toBe('form text');
  });

  it('sends the enhanced prompt, from the form and from the bar, when Enhance is on', async () => {
    overrides['/api/v1/demo-image'] = () => json({ request_id: 'req-4' });
    overrides['/api/v1/predictions/req-4/result'] = () => json({ status: 'completed', outputs: ['https://cdn.example.com/d.png'] });
    render(<GoAiStudio apiKey="k" />);
    await settle();
    fireEvent.click(screen.getByRole('button', { name: /Enhance/ }));
    fireEvent.change(bar(), { target: { value: 'a red fox' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Generate' }).at(-1));
    await waitFor(() => expect(calls.includes('/api/v1/demo-image')).toBe(true), { timeout: 5000 });
    expect(submitted().prompt).toBe('a red fox, highly detailed, professional quality, 8k resolution, masterpiece');
  });
});

describe('optional and required prompts', () => {
  const OPTIONAL = {
    name: 'demo-image', required_fields: ['image_url'],
    input_schema: { schemas: { input_data: { properties: {
      prompt: { type: 'string', description: 'Optional guidance' },
      image_url: { type: 'string', format: 'uri' },
    } } } },
  };
  const formGenerate = () => screen.getAllByRole('button', { name: 'Generate' })[0];

  it('leaves the form Generate button enabled when the prompt is optional', async () => {
    overrides['/api/v1/models/demo-image'] = () => json(OPTIONAL);
    render(<GoAiStudio apiKey="k" />);
    await settle();
    expect(document.querySelector('.dynamic-form-fields textarea')).not.toBeNull();
    expect(formGenerate()).not.toBeDisabled();
  });

  it('still disables it while a required prompt is empty', async () => {
    render(<GoAiStudio apiKey="k" />);
    await settle();
    expect(formGenerate()).toBeDisabled();
    fireEvent.change(document.querySelector('.dynamic-form-fields textarea'), { target: { value: 'a fox' } });
    expect(formGenerate()).not.toBeDisabled();
  });
});

describe('field details', () => {
  const FIELDS = {
    name: 'demo-image', required_fields: ['text'],
    input_schema: { schemas: { input_data: { properties: {
      text: { type: 'string', examples: ['Say hello'] },
      extra: { type: 'object' },
      loud: { type: 'boolean', title: 'Loud mode' },
    } } } },
  };
  const open = async () => {
    overrides['/api/v1/models/demo-image'] = () => json(FIELDS);
    render(<GoAiStudio apiKey="k" />);
    await settle();
    const advanced = screen.queryByRole('button', { name: /Advanced/ });
    if (advanced) fireEvent.click(advanced);
  };

  it('puts an example into the field that supplied it (text, not prompt)', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Say hello' }));
    expect(document.querySelector('.dynamic-form-fields textarea').value).toBe('Say hello');
  });

  it('names the switch for screen readers', async () => {
    await open();
    expect(screen.getByRole('switch', { name: 'Loud mode' })).toBeInTheDocument();
  });

  it('rejects JSON that is not an object in an object field', async () => {
    await open();
    const box = screen.getByLabelText(/extra/i);
    fireEvent.change(box, { target: { value: '42' } });
    expect(box).toHaveAttribute('aria-invalid', 'true');
    fireEvent.change(box, { target: { value: '{"a":1}' } });
    expect(box).toHaveAttribute('aria-invalid', 'false');
  });
});

describe('typing while a run is in flight', () => {
  it('keeps the next prompt typed in the bar when the first run finishes', async () => {
    let finish;
    overrides['/api/v1/demo-image'] = () => json({ request_id: 'req-slow' });
    overrides['/api/v1/predictions/req-slow/result'] = () => new Promise((resolve) => { finish = () => resolve(json({ status: 'completed', outputs: ['https://cdn.example.com/s.png'] })); });
    render(<GoAiStudio apiKey="k" />);
    await settle();
    fireEvent.change(bar(), { target: { value: 'first prompt' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Generate' }).at(-1));
    await waitFor(() => expect(finish).toBeTypeOf('function'), { timeout: 5000 });
    fireEvent.change(bar(), { target: { value: 'second prompt' } });
    await act(async () => { finish(); await new Promise((r) => setTimeout(r, 50)); });
    expect(bar().value).toBe('second prompt');
  });
});

describe('cost estimate', () => {
  it('shows the price of the latest edit even when an older estimate finishes last', async () => {
    const releases = [];
    overrides['/api/v1/models/demo-image/estimate-cost'] = (init) => new Promise((resolve) => {
      const body = JSON.parse(init.body || '{}');
      releases.push(() => resolve(json({ cost: body.prompt === 'second' ? 0.99 : 0.11 })));
    });
    render(<GoAiStudio apiKey="k" />);
    await settle();
    const field = () => document.querySelector('.dynamic-form-fields textarea');
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fireEvent.change(field(), { target: { value: 'first' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(600); });
    fireEvent.change(field(), { target: { value: 'second' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(600); });
    vi.useRealTimers();
    expect(releases.length).toBeGreaterThanOrEqual(2);
    // the newest request answers first, then the older one arrives late
    await act(async () => { releases[releases.length - 1](); releases[releases.length - 2](); await new Promise((r) => setTimeout(r, 30)); });
    expect(document.querySelector('.dynamic-form-cost')?.textContent).toContain('0.99');
  });
});

describe('the price matches what each Generate button sends', () => {
  const priced = [];
  const setupPrice = () => {
    priced.length = 0;
    overrides['/api/v1/models/demo-image/estimate-cost'] = (init) => {
      const body = JSON.parse(init.body || '{}');
      priced.push(body.prompt);
      return json({ cost: 0.01 * String(body.prompt || '').length });
    };
  };
  const wait600 = async () => { await act(async () => { await vi.advanceTimersByTimeAsync(600); }); };

  it('prices the bar\'s text beside the bar button, enhanced when Enhance is on', async () => {
    setupPrice();
    render(<GoAiStudio apiKey="k" />);
    await settle();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fireEvent.change(bar(), { target: { value: 'a red fox' } });
    await wait600();
    expect(priced).toContain('a red fox');
    fireEvent.click(screen.getByRole('button', { name: /Enhance/ }));
    await wait600();
    vi.useRealTimers();
    expect(priced.some((p) => p && p.startsWith('a red fox, highly detailed'))).toBe(true);
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(document.querySelector('.go-ai-prompt-cost')?.textContent).toMatch(/^~/);
  });
});

describe('stylesheet', () => {
  it('styles the picker root the portal renders, which carries the scope class itself', async () => {
    const fs = await import('node:fs');
    const css = fs.readFileSync(`${process.cwd()}/src/apps/go-ai-studio/goAiStudio.css`, 'utf8');
    expect(css).toContain('.go-ai-scope.model-selector-picker {');
    expect(css).not.toContain('.go-ai-scope .model-selector-picker {');
  });
});

describe('long pick-lists', () => {
  const NAMES = Array.from({ length: 12 }, (_, i) => `effect-${i + 1}`);
  const LONG = {
    name: 'demo-image', required_fields: ['prompt'],
    input_schema: { schemas: { input_data: { properties: {
      prompt: { type: 'string' },
      name: { type: 'string', enum: NAMES },
    } } } },
  };

  it('shows every choice of a string enum with more than eight values', async () => {
    overrides['/api/v1/models/demo-image'] = () => json(LONG);
    render(<GoAiStudio apiKey="k" />);
    await settle();
    const advanced = screen.queryByRole('button', { name: /Advanced/ });
    if (advanced) fireEvent.click(advanced);
    const select = Array.from(document.querySelectorAll('.dynamic-form-fields select')).find((el) => el.querySelector('option[value="effect-1"]'));
    expect(select).toBeTruthy();
    expect(Array.from(select.querySelectorAll('option')).map((o) => o.value)).toEqual(['', ...NAMES]);
  });
});

describe('Reset keeps the defaults the form shows', () => {
  it('still sends a required field\'s default after Reset', async () => {
    overrides['/api/v1/demo-image'] = () => json({ request_id: 'req-5' });
    overrides['/api/v1/predictions/req-5/result'] = () => json({ status: 'completed', outputs: ['https://cdn.example.com/e.png'] });
    render(<GoAiStudio apiKey="k" />);
    await settle();
    fireEvent.click(await screen.findByRole('button', { name: 'Reset' }));
    fireEvent.change(bar(), { target: { value: 'a boat' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Generate' }).at(-1));
    await waitFor(() => expect(calls.includes('/api/v1/demo-image')).toBe(true), { timeout: 5000 });
    const body = JSON.parse(vi.mocked(fetch).mock.calls.find(([u]) => String(u) === '/api/v1/demo-image')[1].body);
    expect(body).toMatchObject({ prompt: 'a boat', mode: 'lite' });
  });
});

describe('an unusable JSON draft', () => {
  it('keeps both Generate buttons from sending a run until the draft is fixed or cleared', async () => {
    overrides['/api/v1/demo-image'] = () => json({ request_id: 'req-bad' });
    overrides['/api/v1/predictions/req-bad/result'] = () => json({ status: 'completed', outputs: ['https://cdn.example.com/c.png'] });
    render(<GoAiStudio apiKey="k" />);
    await settle();
    fireEvent.change(bar(), { target: { value: 'a bird' } });
    fireEvent.click(await screen.findByRole('button', { name: /Advanced/ }));
    const box = screen.getByLabelText(/dialogue/i);
    fireEvent.change(box, { target: { value: '[' } });
    const buttons = screen.getAllByRole('button', { name: 'Generate' });
    for (const b of buttons) expect(b).toBeDisabled();
    fireEvent.click(buttons.at(-1));
    await settle();
    expect(calls.filter((p) => p === '/api/v1/demo-image')).toHaveLength(0);
    fireEvent.change(box, { target: { value: '' } });
    // The form's own button also wants its own prompt filled in, so only the bar's button is checked here.
    expect(screen.getAllByRole('button', { name: 'Generate' }).at(-1)).not.toBeDisabled();
  });
});

describe('the balance after a key change', () => {
  it('shows the new account\'s balance even when the old key\'s reply arrives last', async () => {
    let releaseOld;
    let n = 0;
    overrides['/api/v1/account/balance'] = () => {
      n += 1;
      if (n === 1) return new Promise((resolve) => { releaseOld = () => resolve(json({ balance: 111 })); });
      return json({ balance: 7 });
    };
    const { rerender } = render(<GoAiStudio apiKey="old" />);
    await settle();
    rerender(<GoAiStudio apiKey="new" />);
    await settle();
    await waitFor(() => expect(document.querySelector('.go-ai-balance-value')?.textContent).toContain('7'));
    releaseOld();
    await settle();
    expect(document.querySelector('.go-ai-balance-value')?.textContent).toContain('7');
    expect(document.querySelector('.go-ai-balance-value')?.textContent).not.toContain('111');
  });
});

describe('the model form after a key change', () => {
  it('loads the new key\'s own schema for the same model id, and drops the old key\'s fields', async () => {
    const detailFor = (title) => ({
      name: 'demo-image', required_fields: ['prompt'],
      input_schema: { schemas: { input_data: { properties: { prompt: { type: 'string' }, resolution: { type: 'string', title } } } } },
    });
    overrides['/api/v1/models/demo-image'] = (init) => json(detailFor(new Headers(init.headers).get('x-api-key') === 'old' ? 'From the old key' : 'From the new key'));
    const { rerender } = render(<GoAiStudio apiKey="old" />);
    await settle();
    await waitFor(() => expect(document.body.textContent).toContain('From the old key'));
    rerender(<GoAiStudio apiKey="new" />);
    await settle();
    await waitFor(() => expect(document.body.textContent).toContain('From the new key'));
    expect(document.body.textContent).not.toContain('From the old key');
  });
});

describe('readiness of the prompt bar', () => {
  const barGenerate = () => screen.getAllByRole('button', { name: 'Generate' }).at(-1);

  it('stays off while a model whose catalog entry has inputs but no endpoint is still loading its detail', async () => {
    let release;
    const pending = new Promise((resolve) => { release = () => resolve(); });
    overrides['/api/v1/models'] = () => json({ models: [{ name: 'demo-image', group_of: 'image', category: 'Text to Image', input_schema: { schemas: { input_data: { properties: { prompt: { type: 'string' } } } } } }] });
    // The studio and the form both ask for the detail: every request waits for the same release.
    overrides['/api/v1/models/demo-image'] = async () => { await pending; return json({ ...DETAIL, endpoint_url: 'demo-image' }); };
    render(<GoAiStudio apiKey="k" />);
    await settle();
    fireEvent.change(bar(), { target: { value: 'a cat' } });
    expect(barGenerate()).toBeDisabled();
    release();
    await settle();
    await waitFor(() => expect(barGenerate()).not.toBeDisabled());
  });

  it('tries the load again when the same model is picked after its inputs failed to load', async () => {
    let broken = true;
    overrides['/api/v1/models/demo-image'] = () => (broken ? json({ message: 'down' }) : json(DETAIL));
    render(<GoAiStudio apiKey="k" />);
    await settle();
    expect(screen.getByRole('status')).toHaveTextContent(/Could not load/);
    fireEvent.change(bar(), { target: { value: 'a cat' } });
    expect(barGenerate()).toBeDisabled();
    broken = false;
    fireEvent.click(screen.getByRole('button', { name: /demo-image/ }));
    await settle();
    fireEvent.click(screen.getByRole('option', { name: /demo-image/ }));
    await settle();
    await waitFor(() => expect(barGenerate()).not.toBeDisabled());
    expect(screen.queryByText(/Could not load/)).toBeNull();
  });

  it('does not send a paid run on Enter while the form has not loaded its inputs', async () => {
    let n = 0;
    // The form asks first and its reply fails; the studio's own load works, so the bar has a prompt field but the form is not ready.
    overrides['/api/v1/models/demo-image'] = () => { n += 1; return n === 1 ? json({ message: 'down' }) : json(DETAIL); };
    render(<GoAiStudio apiKey="k" />);
    await settle();
    fireEvent.change(bar(), { target: { value: 'a cat' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await settle();
    expect(calls.filter((p) => p === '/api/v1/demo-image')).toHaveLength(0);
    expect(screen.getByRole('status')).toHaveTextContent(/still loading/);
  });

  it('retries the form when only the form\'s own schema request failed', async () => {
    let n = 0;
    // The studio and the form each ask for the detail; the form asks first (child effects run before the studio's), and only that reply fails.
    overrides['/api/v1/models/demo-image'] = () => { n += 1; return n === 1 ? json({ message: 'down' }) : json(DETAIL); };
    render(<GoAiStudio apiKey="k" />);
    await settle();
    fireEvent.change(bar(), { target: { value: 'a cat' } });
    expect(screen.getAllByRole('button', { name: 'Generate' }).at(-1)).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /demo-image/ }));
    await settle();
    fireEvent.click(screen.getByRole('option', { name: /demo-image/ }));
    await settle();
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Generate' }).at(-1)).not.toBeDisabled());
  });

  it('stays ready after its own Generate rejected, since only a failed schema load makes the form unready', async () => {
    // Let the studio load the registry for this model, then mount the form on its own.
    const { unmount } = render(<GoAiStudio apiKey="k" />);
    await settle();
    unmount();
    const ready = vi.fn();
    render(<DynamicModelForm modelId="demo-image" onGenerate={() => Promise.reject(new Error('rejected'))} onReadyChange={ready} />);
    await settle();
    expect(ready).toHaveBeenLastCalledWith(true);
    const formPrompt = screen.getByRole('textbox', { name: /prompt/i });
    fireEvent.change(formPrompt, { target: { value: 'a cat' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }));
    await settle();
    expect(screen.getByText('rejected')).toBeInTheDocument();
    expect(ready).toHaveBeenLastCalledWith(true);
  });
});
