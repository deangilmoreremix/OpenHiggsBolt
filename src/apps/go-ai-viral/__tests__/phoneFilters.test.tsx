// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }) }));
vi.mock('@/components/SocialPublishProvider', () => ({ useSocialPublish: () => ({ openPublish: vi.fn() }) }));
vi.mock('@/shared/personalization', () => ({ useDemoPersonalize: () => ({ openPersonalize: vi.fn() }) }));

import GoAiViralStudio from '../GoAiViralStudio';

describe('GO-Viral on a phone', () => {
  it('keeps the filters behind a button so the feed has the width', () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ data: [], meta: {}, pagination: { totalPages: 1 } }) })));
    vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
    const { container } = render(<GoAiViralStudio />);
    const filters = container.querySelector('aside')!;
    expect(filters.className).toContain('hidden md:block');
    const toggle = screen.getByRole('button', { name: 'Filters' });
    fireEvent.click(toggle);
    expect(filters.className).not.toContain('hidden');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
  });

  it('keeps every header tab reachable', () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ data: [], meta: {}, pagination: { totalPages: 1 } }) })));
    vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
    render(<GoAiViralStudio />);
    const academy = screen.getAllByRole('button', { name: 'Academy' })[0];
    const tabs = academy.parentElement!;
    expect(tabs.className).toContain('overflow-x-auto');
    expect(tabs.className).toContain('min-w-0');
    expect(academy.className).toContain('flex-shrink-0');
  });
});
