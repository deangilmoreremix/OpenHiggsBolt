// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import VslSection from '../VslSection';
import { VSL } from '@/data/vsl';

describe('VslSection', () => {
  afterEach(cleanup);

  it('has ordered chapters inside the video length', () => {
    const starts = VSL.chapters.map((c) => c.startSec);
    expect(starts[0]).toBe(0);
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
    expect(starts[starts.length - 1]).toBeLessThan(VSL.seconds);
  });

  it('loads nothing until play and lists every chapter', () => {
    const { container } = render(<VslSection />);
    const video = container.querySelector('video')!;
    expect(video.getAttribute('preload')).toBe('none');
    expect(video.getAttribute('poster')).toBe(VSL.posterSrc);
    expect(container.querySelectorAll('ol > li')).toHaveLength(VSL.chapters.length);
    expect(container.querySelector('section')!.id).toBe('vsl');
  });

  it('seeks when a chapter is chosen', () => {
    const { container } = render(<VslSection />);
    const video = container.querySelector('video') as HTMLVideoElement;
    Object.defineProperty(video, 'readyState', { value: 4, configurable: true });
    video.play = vi.fn().mockResolvedValue(undefined);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(VSL.chapters[3].title.slice(0, 10)) }));
    expect(video.currentTime).toBe(VSL.chapters[3].startSec);
    expect(video.play).toHaveBeenCalled();
  });

  it('is honest that results are samples', () => {
    render(<VslSection />);
    expect(screen.getByText(/sample content/i)).toBeTruthy();
  });
});
