// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';

// Mock next/navigation
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

// Mock gsap to avoid SSR issues in tests
vi.mock('../fx/gsap', () => ({
  gsap: {
    matchMedia: () => ({
      add: vi.fn(),
      revert: vi.fn(),
    }),
  },
  SplitText: vi.fn(),
  MOTION_OK: '(prefers-reduced-motion: no-preference)',
  DESKTOP_MOTION: '(prefers-reduced-motion: no-preference) and (pointer: fine) and (min-width: 1024px)',
  ScrollTrigger: vi.fn(),
}));

import CreatorRevenueCalculator from '../CreatorRevenueCalculator.jsx';
import PersonalizationResearch from '../PersonalizationResearch.jsx';
import BusinessROISection from '../BusinessROISection.jsx';
import BusinessPersonalizationComparison from '../BusinessPersonalizationComparison.jsx';
import PersonalizationCostAdvantage from '../PersonalizationCostAdvantage.jsx';

const hasText = (pattern) => screen.queryAllByText(pattern).length > 0;

describe('CreatorRevenueCalculator', () => {
  it('renders all calculator inputs', () => {
    render(<CreatorRevenueCalculator />);
    const spinbuttons = screen.getAllByRole('spinbutton');
    expect(spinbuttons.length).toBeGreaterThanOrEqual(4);
  });

  it('displays default results correctly', () => {
    render(<CreatorRevenueCalculator />);
    // Default: 5 clients × 4 videos × $500 = $2,000 per client, $10,000 monthly, $120,000 annual
    expect(hasText('$2,000')).toBe(true);
    expect(hasText('$10,000')).toBe(true);
    expect(hasText('$120,000')).toBe(true);
  });

  it('updates results when inputs change', () => {
    render(<CreatorRevenueCalculator />);
    const spinbuttons = screen.getAllByRole('spinbutton');
    // First spinbutton is "Business clients"
    fireEvent.change(spinbuttons[0], { target: { value: '10' } });
    // 10 clients × 4 videos × $500 = $2,000 per client, $20,000 monthly, $240,000 annual
    expect(hasText('$20,000')).toBe(true);
    expect(hasText('$240,000')).toBe(true);
  });

  it('shows disclosure text', () => {
    render(<CreatorRevenueCalculator />);
    expect(hasText(/Hypothetical revenue estimates/i)).toBe(true);
  });
});

describe('PersonalizationResearch', () => {
  it('renders all four statistics', () => {
    render(<PersonalizationResearch />);
    expect(hasText('71%')).toBe(true);
    expect(hasText('76%')).toBe(true);
    expect(hasText('10–15%')).toBe(true);
    expect(hasText('10–30%')).toBe(true);
  });

  it('renders source links', () => {
    render(<PersonalizationResearch />);
    expect(hasText(/McKinsey/i)).toBe(true);
    expect(screen.getAllByRole('link', { name: /Source: McKinsey/i }).length).toBeGreaterThanOrEqual(1);
  });

  it('renders disclosure', () => {
    render(<PersonalizationResearch />);
    expect(hasText(/Independent industry research/i)).toBe(true);
  });
});

describe('BusinessROISection', () => {
  it('renders business ROI examples', () => {
    render(<BusinessROISection />);
    expect(hasText(/Help Businesses Turn Content Into Customers/i)).toBe(true);
    expect(hasText(/Turn Personalized Content Into a Recurring Service/i)).toBe(true);
    expect(hasText(/Restaurant campaign/i)).toBe(true);
    expect(hasText(/\$6,000 additional gross sales/i)).toBe(true);
  });

  it('renders creator revenue examples', () => {
    render(<BusinessROISection />);
    expect(hasText(/\$2,000 monthly gross per client/i)).toBe(true);
    expect(hasText(/\$24,000 annual gross revenue per client/i)).toBe(true);
    expect(hasText(/\$4,000 monthly gross per client/i)).toBe(true);
    expect(hasText(/\$48,000 annual gross revenue per client/i)).toBe(true);
  });

  it('renders disclosures', () => {
    render(<BusinessROISection />);
    expect(hasText(/Hypothetical illustrative scenario/i)).toBe(true);
    expect(hasText(/Suggested service pricing examples/i)).toBe(true);
  });
});

describe('BusinessPersonalizationComparison', () => {
  it('renders both sides of the comparison', () => {
    render(<BusinessPersonalizationComparison />);
    expect(hasText(/Generic AI video/i)).toBe(true);
    expect(hasText(/Personalized business video/i)).toBe(true);
    expect(hasText(/The Same Video\. A Completely Different Business Opportunity\./i)).toBe(true);
  });

  it('renders closing statement', () => {
    render(<BusinessPersonalizationComparison />);
    expect(hasText(/Don’t just create content that gets attention/i)).toBe(true);
  });
});

describe('PersonalizationCostAdvantage', () => {
  it('renders both columns', () => {
    render(<PersonalizationCostAdvantage />);
    expect(hasText(/AI-powered creation/i)).toBe(true);
    expect(hasText(/Supported browser-based personalization/i)).toBe(true);
  });

  it('renders AI credit features', () => {
    render(<PersonalizationCostAdvantage />);
    expect(hasText(/AI video generation/i)).toBe(true);
    expect(hasText(/AI image generation/i)).toBe(true);
  });

  it('renders browser-based features', () => {
    render(<PersonalizationCostAdvantage />);
    expect(hasText(/Logo replacement/i)).toBe(true);
    expect(hasText(/Brand colors/i)).toBe(true);
  });
});
