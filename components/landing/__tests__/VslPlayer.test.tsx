// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import VslPlayer from '../VslPlayer';
import { VSL, VSL_V36, VSL_V37, VSL_V38 } from '@/data/vsl';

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

  it('keeps the main video unchanged and shows the v3.6 video as a separate one', () => {
    expect(VSL.videoSrc).toBe('/vsl/smartvideo-go-vsl.mp4');
    expect(VSL_V36.videoSrc).toBe('/vsl/smartvideo-go-vsl-v3.6.mp4');
    expect(VSL_V36.videoSrc).not.toBe(VSL.videoSrc);
    const starts = VSL_V36.chapters.map((c) => c.startSec);
    expect(starts[0]).toBe(0);
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
    expect(starts[starts.length - 1]).toBeLessThan(VSL_V36.seconds);
    const { container } = render(<VslPlayer vsl={VSL_V36} sectionId="vsl-v36" />);
    expect(container.querySelector('video')!.getAttribute('poster')).toBe(VSL_V36.posterSrc);
    expect(container.querySelector('#vsl-v36')).toBeTruthy();
    expect(container.querySelectorAll('ol > li')).toHaveLength(VSL_V36.chapters.length);
    expect(screen.getByText(/AI-generated MuAPI footage/i)).toBeTruthy();
  });

  it('does not add the AI-cutaway note to the main video', () => {
    render(<VslPlayer />);
    expect(screen.queryByText(/AI-generated MuAPI footage/i)).toBeNull();
  });

  it('plays the v3.7 video from its own files and leaves the other videos alone', () => {
    expect(VSL_V37.videoSrc).toBe('/vsl/smartvideo-go-vsl-v3.7.mp4');
    expect(VSL_V37.videoSrc).not.toBe(VSL.videoSrc);
    expect(VSL_V37.videoSrc).not.toBe(VSL_V36.videoSrc);
    const starts = VSL_V37.chapters.map((c) => c.startSec);
    expect(starts[0]).toBe(0);
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
    expect(starts[starts.length - 1]).toBeLessThan(VSL_V37.seconds);
    const { container } = render(<VslPlayer vsl={VSL_V37} sectionId="vsl-v37" />);
    expect(container.querySelector('video')!.getAttribute('poster')).toBe(VSL_V37.posterSrc);
    expect(container.querySelectorAll('ol > li')).toHaveLength(VSL_V37.chapters.length);
  });

  it('plays the v3.8 video from its own files and leaves the other videos alone', () => {
    expect(VSL_V38.videoSrc).toBe('/vsl/smartvideo-go-vsl-v3.8.mp4');
    expect(VSL_V38.videoSrc).not.toBe(VSL.videoSrc);
    expect(VSL_V38.videoSrc).not.toBe(VSL_V36.videoSrc);
    expect(VSL_V38.videoSrc).not.toBe(VSL_V37.videoSrc);
    const starts = VSL_V38.chapters.map((c) => c.startSec);
    expect(starts[0]).toBe(0);
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
    expect(starts[starts.length - 1]).toBeLessThan(VSL_V38.seconds);
    const { container } = render(<VslPlayer vsl={VSL_V38} sectionId="vsl-v38" />);
    expect(container.querySelector('video')!.getAttribute('poster')).toBe(VSL_V38.posterSrc);
    expect(container.querySelectorAll('ol > li')).toHaveLength(VSL_V38.chapters.length);
    const track = container.querySelector('video track');
    expect(track?.getAttribute('src')).toBe('/vsl/smartvideo-go-vsl-v3.8.vtt');
    expect(track?.getAttribute('kind')).toBe('captions');
  });

  it('adds no captions track to videos without a caption file', () => {
    const { container } = render(<VslPlayer />);
    expect(container.querySelector('video track')).toBeNull();
  });
});
