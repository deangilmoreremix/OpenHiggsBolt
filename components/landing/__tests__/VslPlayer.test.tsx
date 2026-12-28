// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import VslPlayer from '../VslPlayer';
import { VSL } from '@/data/vsl';

describe('VslPlayer', () => {
  afterEach(cleanup);

  it('has ordered chapters inside the video length', () => {
    const starts = VSL.chapters.map((c) => c.startSec);
    expect(starts[0]).toBe(0);
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
    expect(starts[starts.length - 1]).toBeLessThan(VSL.seconds);
  });

  it('loads nothing until play, shows a play arrow and lists every chapter', () => {
    const { container } = render(<VslPlayer />);
    const video = container.querySelector('video')!;
    expect(video.getAttribute('preload')).toBe('none');
    expect(video.getAttribute('poster')).toBe(VSL.posterSrc);
    expect(screen.getByRole('button', { name: /play the overview video/i })).toBeTruthy();
    expect(container.querySelectorAll('ol > li')).toHaveLength(VSL.chapters.length);
    expect(container.querySelector('#vsl')).toBeTruthy();
  });

  it('plays from the arrow and hides it while playing', () => {
    const { container } = render(<VslPlayer />);
    const video = container.querySelector('video') as HTMLVideoElement;
    video.play = vi.fn().mockResolvedValue(undefined);
    fireEvent.click(screen.getByRole('button', { name: /play the overview video/i }));
    expect(video.play).toHaveBeenCalled();
    fireEvent.play(video);
    expect(screen.queryByRole('button', { name: /play the overview video/i })).toBeNull();
    fireEvent.pause(video);
    expect(screen.getByRole('button', { name: /play the overview video/i })).toBeTruthy();
  });

  it('seeks when a chapter is chosen', () => {
    const { container } = render(<VslPlayer />);
    const video = container.querySelector('video') as HTMLVideoElement;
    Object.defineProperty(video, 'readyState', { value: 4, configurable: true });
    video.play = vi.fn().mockResolvedValue(undefined);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(VSL.chapters[3].title.slice(0, 10)) }));
    expect(video.currentTime).toBe(VSL.chapters[3].startSec);
    expect(video.play).toHaveBeenCalled();
  });

  it('is honest that studio results are real and the walkthrough business is a sample', () => {
    render(<VslPlayer />);
    expect(screen.getByText(/real MuAPI output/i)).toBeTruthy();
    expect(screen.getByText(/sample business/i)).toBeTruthy();
  });
});
