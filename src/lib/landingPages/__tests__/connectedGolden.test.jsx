// @vitest-environment jsdom
// Pages that do not use the newly connected features must render exactly as they did before. The golden file holds the server HTML hash of
// forms and whole starter pages made with the code BEFORE the transcript / lazy-video / qualification wiring (written once with WRITE_GOLDEN=1
// against the previous commit); this test compares today's output with it.
import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

vi.hoisted(() => { globalThis.IS_REACT_ACT_ENVIRONMENT = true; globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; });
import { Render } from '@puckeditor/core';
import { puckConfig } from '../puck/config.jsx';
import { LeadForm } from '../puck/components.jsx';
import { PageContext } from '../puck/context.js';
import { PUCK_TEMPLATES } from '../puck/designs.js';

const GOLDEN = path.join(__dirname, 'fixtures', 'unchangedRender.json');
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 24);
const page = { id: 'pg', title: 'Golden', video_url: 'https://cdn.test/v.mp4', poster_url: null, duration: null };
const wrap = (node, extra = {}) => <PageContext.Provider value={{ page, tokens: {}, handlers: {}, preview: false, ...extra }}>{node}</PageContext.Provider>;
const FIELDS = [{ key: 'name', label: 'Name', type: 'text', required: true }, { key: 'email', label: 'Email', type: 'email', required: true }, { key: 'size', label: 'Size', type: 'select', options: 'Small\nLarge' }, { key: 'note', label: 'Note', type: 'textarea' }];
const STEPPED = [{ key: 'name', label: 'Name', type: 'text', required: true }, { key: 'email', label: 'Email', type: 'email', required: true, step: 2 }];

export const snapshot = () => {
  const out = {};
  out['form: default boxes'] = renderToString(wrap(<LeadForm title="T" submitLabel="Send" />));
  out['form: custom boxes'] = renderToString(wrap(<LeadForm title="T" fields={FIELDS} submitLabel="Send" />));
  out['form: two steps'] = renderToString(wrap(<LeadForm title="T" fields={STEPPED} submitLabel="Send" />));
  out['form: preset qualification'] = renderToString(wrap(<LeadForm options={{ qualification: 'budget' }} title="T" fields={FIELDS} submitLabel="Send" />));
  PUCK_TEMPLATES.slice(0, 40).forEach((t) => { out[`page: ${t.id}`] = renderToString(wrap(<Render config={puckConfig} data={t.puckData} />)); });
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, sha(v)]));
};

describe('pages that use none of the newly connected features render as before', () => {
  it('matches the saved golden hashes', () => {
    const now = snapshot();
    if (process.env.WRITE_GOLDEN) { fs.writeFileSync(GOLDEN, JSON.stringify(now, null, 1)); return; }
    const golden = JSON.parse(fs.readFileSync(GOLDEN, 'utf8'));
    const changed = Object.keys(golden).filter((k) => golden[k] !== now[k]);
    expect(changed).toEqual([]);
    expect(Object.keys(now).length).toBe(Object.keys(golden).length);
  });
});
