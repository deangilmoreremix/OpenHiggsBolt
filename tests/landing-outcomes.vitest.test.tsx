import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import LandingOutcomes from '../components/landing/LandingOutcomes';
import { STUDIO_GOALS } from '../src/studioGuides/outcomes.js';

describe('landing outcomes section', () => {
  it('lists every outcome collapsed, with its full content in the server HTML', () => {
    const html = renderToStaticMarkup(<LandingOutcomes />);
    expect(html.match(/<details/g)).toHaveLength(STUDIO_GOALS.length);
    expect(html).not.toMatch(/<details[^>]* open/);
    for (const title of ['How you get there', 'What you need', 'What you walk away with']) expect(html.split(title).length - 1, title).toBe(STUDIO_GOALS.length);
    expect(html).toContain('href="/outcomes"');
    expect(html).toMatch(/data-watch="" href="\/demos\/[^"]+\/#demo-video"/);
  });
});
