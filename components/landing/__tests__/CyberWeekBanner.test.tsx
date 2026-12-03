// @vitest-environment jsdom
import { afterEach, describe, it, expect } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import React from 'react';
import CyberWeekBanner from '../CyberWeekBanner';

describe('CyberWeekBanner', () => {
  afterEach(cleanup);
  it('says Cyber Week sale 50% off, with no date', () => {
    const { container } = render(<CyberWeekBanner />);
    expect(screen.getByRole('region', { name: /cyber week sale, 50% off/i })).toBeTruthy();
    expect(container.textContent).toMatch(/CYBER WEEK SALE/);
    expect(container.textContent).toMatch(/50% OFF/);
    expect(container.textContent).not.toMatch(/\b(ends|until|through|dec|nov|\d{1,2}\/\d{1,2})\b/i);
  });
  it('hides the duplicate marquee half from assistive tech', () => {
    const { container } = render(<CyberWeekBanner />);
    expect(container.querySelectorAll('.cyber-marquee-row')).toHaveLength(2);
    expect(container.querySelectorAll('.cyber-marquee-row[aria-hidden="true"]')).toHaveLength(1);
  });
});
