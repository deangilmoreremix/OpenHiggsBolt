// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import HowToCreate from '@/components/landing/HowToCreate';
import { HowToVideo } from '@/components/help/HelpAgent';
import { DEEP_DIVE_FAMILIES, STUDIO_DEEP_DIVES, deepDiveForStudio, deepDivesByFamily } from '@/data/studioDeepDives';

afterEach(cleanup);

describe('deep dive helpers', () => {
  it('groups every deep dive under exactly one family, in family order', () => {
    const groups = deepDivesByFamily();
    expect(groups.map((g) => g.family)).toEqual([...DEEP_DIVE_FAMILIES]);
    expect(groups.flatMap((g) => g.dives).length).toBe(STUDIO_DEEP_DIVES.length);
  });

  it('finds the deep dive for every studio id the shell and assistant use', () => {
    for (const id of ['image', 'video', 'audio', 'edit', 'clipping', 'brand-studio', 'photo-studio', 'go-ai-viral', 'smartwarmupai', 'apps']) {
      expect(deepDiveForStudio(id)?.videoSrc, id).toBe(`/deep-dives/${id}.mp4`);
    }
    expect(deepDiveForStudio('smartdownloader')?.id).toBe('media');
    expect(deepDiveForStudio('video-outreach')?.id).toBe('outreach');
    expect(deepDiveForStudio('video-pages')?.id).toBe('videopages');
    expect(deepDiveForStudio(null)).toBeUndefined();
    expect(deepDiveForStudio('not-a-studio')).toBeUndefined();
  });
});

describe('How to create page', () => {
  it('lists every deep dive video under its family heading', () => {
    render(<HowToCreate />);
    expect(screen.getByRole('heading', { level: 1, name: /Learn every studio/ })).toBeTruthy();
    for (const { family, dives } of deepDivesByFamily()) {
      const section = screen.getByRole('heading', { level: 2, name: new RegExp(family) }).closest('section')!;
      for (const d of dives) expect(within(section).getByRole('button', { name: `Play the ${d.name} how-to video` }), d.id).toBeTruthy();
    }
  });

  it('downloads nothing until a video is played, then plays that studio deep dive', () => {
    const { container } = render(<HowToCreate />);
    expect(container.querySelectorAll('video').length).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Play the Image Studio how-to video' }));
    const video = container.querySelector('video')!;
    expect(video.querySelector('source')?.getAttribute('src')).toBe('/deep-dives/image.mp4');
  });
});

describe('Ask GO AI how-to video', () => {
  it('shows the studio deep dive and plays it on press', () => {
    const dive = deepDiveForStudio('image')!;
    const { container } = render(<HowToVideo dive={dive} />);
    expect(screen.getByTestId('help-howto-video').textContent).toMatch(/Watch how to use Image Studio/);
    expect(container.querySelectorAll('video').length).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: /Play the Image Studio how-to video/ }));
    expect(container.querySelector('source')?.getAttribute('src')).toBe(dive.videoSrc);
    expect(container.querySelector('a')?.getAttribute('href')).toBe('/how-to-create#image');
  });
});

describe('How to create: every demo video is on the page', () => {
  it('has the tour, the overview and one quick demo per studio demo', async () => {
    const { STUDIO_DEMOS } = await import('@/data/studioDemos');
    render(<HowToCreate />);
    expect(screen.getByRole('button', { name: 'Play the Studio tour tour video' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Play the SmartVideo GO overview overview video' })).toBeTruthy();
    for (const d of STUDIO_DEMOS) expect(screen.getByRole('button', { name: `Play the ${d.name} quick demo video` }), d.id).toBeTruthy();
  });
});

describe('relatedDeepDivesForStudio', () => {
  it('maps every deep dive without a studio tab to a host studio and never repeats the studio\'s own video', async () => {
    const { relatedDeepDivesForStudio, RELATED_DEEP_DIVES } = await import('@/data/studioDeepDives');
    const covered = new Set(Object.values(RELATED_DEEP_DIVES).flat());
    for (const id of ['caption', 'skills', 'videopages', 'social']) expect(covered.has(id), id).toBe(true);
    for (const studio of Object.keys(RELATED_DEEP_DIVES)) {
      const own = deepDiveForStudio(studio)?.id;
      expect(relatedDeepDivesForStudio(studio).map((d) => d.id), studio).not.toContain(own);
    }
    expect(relatedDeepDivesForStudio('cinema')).toEqual([]);
    expect(relatedDeepDivesForStudio(null)).toEqual([]);
  });
});
