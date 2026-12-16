// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { act } from 'react';
import React from 'react';

vi.mock('next/navigation', () => ({
  useParams: () => ({ slug: 'hollywood-professional-racing-movie-style' }),
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

vi.mock('@/components/SocialPublishProvider', () => ({
  SocialPublishContext: { Provider: ({ children }: any) => children, Consumer: ({ children }: any) => children(null) } as any,
  useSocialPublish: () => {
    throw new Error('useSocialPublish must be used within a <SocialPublishProvider>');
  },
}));

vi.mock('@/lib/authConfig', () => ({
  useAuthConfig: () => ({
    apiKey: 'test-key',
    openaiKey: '',
    setApiKey: vi.fn(),
    setOpenAiKey: vi.fn(),
    clearApiKey: vi.fn(),
    clearOpenAiKey: vi.fn(),
    clearAllKeys: vi.fn(),
    hasApiKey: true,
    hasOpenAiKey: false,
    isAuthenticated: true,
  }),
}));

import DemoDetailPage from '@/app/demo/[slug]/page';
import { DemoPromptProvider } from '@/components/landing/DemoPromptModal';
import { DemoPersonalizeProvider } from '@/shared/personalization';

function Wrapper({ children }: { children: React.ReactNode }) {
  return (
    <DemoPromptProvider>
      <DemoPersonalizeProvider>{children}</DemoPersonalizeProvider>
    </DemoPromptProvider>
  );
}

describe('DemoDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the demo title and category', async () => {
    render(
      <Wrapper>
        <DemoDetailPage />
      </Wrapper>,
    );

    await waitFor(() => {
      expect(screen.getByText('Hollywood Professional Racing Movie Style')).toBeDefined();
    });
  });

  it('shows the full prompt block', async () => {
    render(
      <Wrapper>
        <DemoDetailPage />
      </Wrapper>,
    );

    await waitFor(() => {
      const headings = screen.getAllByText('Full generation prompt');
      expect(headings.length).toBeGreaterThanOrEqual(1);
    });
  });

  it('renders the Create This Style button', async () => {
    render(
      <Wrapper>
        <DemoDetailPage />
      </Wrapper>,
    );

    await waitFor(() => {
      const buttons = screen.getAllByText('Create This Style');
      expect(buttons.length).toBeGreaterThanOrEqual(1);
    });
  });

  it('opens the Video/Cinema picker from the detail page', async () => {
    render(
      <Wrapper>
        <DemoDetailPage />
      </Wrapper>,
    );

    await waitFor(() => {
      const buttons = screen.getAllByText('Create This Style');
      expect(buttons.length).toBeGreaterThanOrEqual(1);
    });

    await act(async () => {
      (screen.getAllByText('Create This Style')[0] as HTMLElement).click();
    });

    expect(screen.getByText('Video Studio')).toBeDefined();
    expect(screen.getByText('Cinema Studio')).toBeDefined();
    expect(screen.queryByText('VFX Studio')).toBeNull();
  });

  it('shows related demos when available', async () => {
    render(
      <Wrapper>
        <DemoDetailPage />
      </Wrapper>,
    );

    await waitFor(() => {
      const headings = screen.getAllByText('Related demos');
      expect(headings.length).toBeGreaterThanOrEqual(1);
    });
  });

  it('does not lock page scroll while a demo is shown', async () => {
    document.body.style.overflow = '';
    render(
      <Wrapper>
        <DemoDetailPage />
      </Wrapper>,
    );
    await waitFor(() => {
      expect(screen.getAllByText('Hollywood Professional Racing Movie Style').length).toBeGreaterThanOrEqual(1);
    });
    expect(document.body.style.overflow).not.toBe('hidden');
  });

  it('shows a real frame for related demos whose poster is only a generated SVG', async () => {
    const { container } = render(
      <Wrapper>
        <DemoDetailPage />
      </Wrapper>,
    );
    await waitFor(() => {
      expect(screen.getAllByText('Related demos').length).toBeGreaterThanOrEqual(1);
    });
    const cards = container.querySelectorAll('button[aria-label^="View related demo"]');
    expect(cards.length).toBeGreaterThan(0);
    cards.forEach((card) => {
      const video = card.querySelector('video[data-related-thumb="video"]');
      const img = card.querySelector('img');
      // Either a real raster poster image, or a video frame; never a bare SVG gradient as the only thumbnail.
      if (img) expect(img.getAttribute('src') || '').toMatch(/\.(jpe?g|png|webp|avif|gif)/i);
      else expect(video).not.toBeNull();
    });
  });
});

describe('related card preview playback', () => {
  it('plays the preview clip when the card button gets keyboard focus and pauses on blur', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    const { container } = render(
      <Wrapper>
        <DemoDetailPage />
      </Wrapper>,
    );
    await waitFor(() => {
      expect(container.querySelector('button[aria-label^="View related demo"] video[data-related-thumb="video"]')).not.toBeNull();
    });
    const card = container.querySelector('button[aria-label^="View related demo"] video[data-related-thumb="video"]')!.closest('button') as HTMLButtonElement;
    play.mockClear();
    pause.mockClear();
    act(() => card.focus());
    expect(play).toHaveBeenCalledTimes(1);
    act(() => card.blur());
    expect(pause).toHaveBeenCalled();
    play.mockRestore();
    pause.mockRestore();
  });

  it('keeps playing when the mouse leaves a card that still has keyboard focus', async () => {
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
    const { container } = render(
      <Wrapper>
        <DemoDetailPage />
      </Wrapper>,
    );
    await waitFor(() => {
      expect(container.querySelector('button[aria-label^="View related demo"] video[data-related-thumb="video"]')).not.toBeNull();
    });
    const card = container.querySelector('button[aria-label^="View related demo"] video[data-related-thumb="video"]')!.closest('button') as HTMLButtonElement;
    act(() => card.focus());
    pause.mockClear();
    fireEvent.mouseEnter(card);
    fireEvent.mouseLeave(card);
    expect(pause).not.toHaveBeenCalled();
    act(() => card.blur());
    expect(pause).toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});

describe('pickRelatedDemos', () => {
  const base = { sourceRepo: 'a', category: 'Commercial', aspectRatio: '16:9', videoSrc: '/v.webm', posterSrc: '/p.jpg', tags: [] } as any;
  const mk = (slug: string, over: object = {}) => ({ ...base, slug, title: slug, ...over });

  it('ranks shared tags first, then category, then source, and never includes the demo itself', async () => {
    const { pickRelatedDemos } = await import('@/app/demo/[slug]/relatedDemos');
    const me = mk('me', { tags: ['luxury', 'skincare'] });
    const all = [
      me,
      mk('same-category', { sourceRepo: 'b' }),
      mk('two-tags', { sourceRepo: 'b', category: 'Other', tags: ['luxury', 'skincare'] }),
      mk('one-tag', { sourceRepo: 'b', category: 'Other', tags: ['Luxury'] }),
    ];
    expect(pickRelatedDemos(me, all).map((d) => d.slug)).toEqual(['two-tags', 'one-tag', 'same-category']);
  });

  it('skips demos with no video and fills with same-shaped demos when nothing else matches', async () => {
    const { pickRelatedDemos } = await import('@/app/demo/[slug]/relatedDemos');
    const me = mk('me', { sourceRepo: 'x', category: 'Solo' });
    const all = [
      me,
      mk('no-video', { sourceRepo: 'y', category: 'Other', videoSrc: '' }),
      mk('same-shape', { sourceRepo: 'y', category: 'Other' }),
      mk('other-shape', { sourceRepo: 'y', category: 'Other', aspectRatio: '9:16' }),
    ];
    expect(pickRelatedDemos(me, all).map((d) => d.slug)).toEqual(['same-shape']);
  });
});
