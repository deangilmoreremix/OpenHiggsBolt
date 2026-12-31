// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import FirstFrame from '../FirstFrame.jsx';
import { probeVideo } from '../probeVideo';
import { holdReferrer } from '../videoReferrer';

afterEach(cleanup);
const policy = () => document.head.querySelector('meta[name="referrer"]')?.content;

describe('loading from video.twimg.com', () => {
  it('sends no site address until the first frame is there', () => {
    const view = render(<FirstFrame url="https://video.twimg.com/a.mp4" />);
    expect(policy()).toBe('no-referrer');
    fireEvent.loadedData(view.container.querySelector('video'));
    expect(policy()).toBe('strict-origin-when-cross-origin');
  });

  it('keeps the address back while another load still needs it', () => {
    const first = holdReferrer('https://video.twimg.com/a.mp4');
    const second = holdReferrer('https://video.twimg.com/b.mp4');
    first();
    first();
    expect(policy()).toBe('no-referrer');
    second();
    expect(policy()).toBe('strict-origin-when-cross-origin');
  });
});

describe('giving up on a video check', () => {
  it('stops the download, not only the answer', () => {
    const load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
    const stop = probeVideo(['https://video.twimg.com/a.mp4'], () => {});
    load.mockClear();
    stop();
    expect(load).toHaveBeenCalledTimes(1);
    expect(load.mock.contexts[0].hasAttribute('src')).toBe(false);
    expect(policy()).toBe('strict-origin-when-cross-origin');
    load.mockRestore();
  });
});
