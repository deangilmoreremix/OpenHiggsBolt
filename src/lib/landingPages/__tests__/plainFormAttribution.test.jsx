// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

vi.hoisted(() => { globalThis.IS_REACT_ACT_ENVIRONMENT = true; globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; });
import { LeadForm } from '../puck/components.jsx';
import { PageContext } from '../puck/context.js';

const FIELDS = [{ key: 'name', label: 'Name', type: 'text', required: false }];
beforeEach(() => { document.body.innerHTML = ''; localStorage.clear(); });

describe('a plain (not advanced) form still sends the visit source with the lead', () => {
  it('sends utm tags from the page address', async () => {
    window.history.pushState({}, '', '/p/demo?utm_source=newsletter&utm_medium=email');
    const onLead = vi.fn(async () => ({}));
    const host = document.createElement('div'); document.body.appendChild(host);
    const r = createRoot(host);
    act(() => r.render(<PageContext.Provider value={{ page: { id: 'page1234' }, tokens: {}, handlers: { onLead }, preview: false }}><LeadForm title="T" submitLabel="Send" fields={FIELDS} /></PageContext.Provider>));
    await act(async () => { host.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(onLead.mock.calls[0][1].attribution).toMatchObject({ source: 'newsletter', medium: 'email' });
    window.history.pushState({}, '', '/');
  });
});
