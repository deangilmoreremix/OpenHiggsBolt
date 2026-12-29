// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import React from 'react';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/components/SocialPublishProvider', () => ({ useSocialPublish: () => ({ openPublish: vi.fn() }) }));
vi.mock('@/shared/personalization', () => ({ useDemoPersonalize: () => ({ openPersonalize: vi.fn() }) }));
vi.mock('@/libs/viralMediaResolver', async (original) => ({
  ...(await original<object>()),
  resolvePromptRecordImage: () => ({ imageUrl: 'https://cdn.example.test/clip', candidates: ['https://cdn.example.test/clip', 'https://cdn.example.test/clip2'] }),
}));

import { ListRowThumbnail } from '../GoAiViralStudio';

describe('a list row the feed labels as a picture', () => {
  it('shows the first frame when the file is a video, and the icon when it is neither', () => {
    const { container } = render(<ListRowThumbnail record={{ title: 'Clip', mediaType: 'image' } as any} />);
    fireEvent.error(container.querySelector('img')!);
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('video')!.getAttribute('src')).toBe('https://cdn.example.test/clip#t=0.1');
    fireEvent.error(container.querySelector('video')!);
    expect(container.querySelector('video')!.getAttribute('src')).toBe('https://cdn.example.test/clip2#t=0.1');
    fireEvent.error(container.querySelector('video')!);
    expect(container.querySelector('video')).toBeNull();
    expect(container.querySelector('svg')).toBeTruthy();
  });
});
