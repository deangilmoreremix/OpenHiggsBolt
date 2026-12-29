// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import CustomerProofSection, { type CustomerProof } from '../CustomerProofSection';
import data from '@/data/customerProof.json';

afterEach(cleanup);
const proof = data as CustomerProof;
const story = { id: 'a', name: 'Ann Example', year: '2018', product: 'VideoRemix', result: '$1 a month', detail: 'Detail.', quote: 'Quote.', video: 'https://example.com/v', photo: null };

describe('CustomerProofSection', () => {
  it('makes no customer claims while there are no customers', () => {
    render(<CustomerProofSection proof={{ ...proof, stories: [], posts: [] }} />);
    expect(screen.getByRole('heading', { level: 2 }).textContent).toContain('real campaigns');
    expect(screen.queryByText(/not typical/)).toBeNull();
    expect(screen.getByText('These companies are not SmartVideo customers.')).toBeTruthy();
  });

  it('dates each story, names its product and adds the results notice', () => {
    render(<CustomerProofSection proof={{ ...proof, stories: [story], posts: [] }} />);
    expect(screen.getByText('VideoRemix, 2018')).toBeTruthy();
    expect(screen.getByText(/not typical/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Watch Ann/ }).getAttribute('href')).toBe(story.video);
  });

  it('every post image exists in public/', () => {
    for (const f of [...proof.posts.map((p) => p.image), ...proof.stories.flatMap((s) => s.photo ?? [])]) expect(existsSync(join(process.cwd(), 'public', f)), f).toBe(true);
  });
});
