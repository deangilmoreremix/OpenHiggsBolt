import { describe, it, expect, vi } from 'vitest';
import { studioCategory, studioEventKey, studioRequestId, emitStudioEvent } from '../studioEvents';

describe('studioCategory', () => {
  it('maps image and thumbnail studio to image_production', () => {
    expect(studioCategory('image')).toBe('image_production');
    expect(studioCategory('thumbnail-studio')).toBe('image_production');
  });

  it('maps video-family tabs to video_production', () => {
    for (const tab of ['video', 'clipping', 'lipsync', 'cinema', 'marketing', 'recast', 'layers', 'motion-control']) {
      expect(studioCategory(tab)).toBe('video_production');
    }
  });

  it('maps audio to audio', () => {
    expect(studioCategory('audio')).toBe('audio');
  });

  it('maps workflow-family tabs to workflows', () => {
    for (const tab of ['workflows', 'agents', 'design-agent']) {
      expect(studioCategory(tab)).toBe('workflows');
    }
  });

  it('maps social, outreach and personalization tabs', () => {
    expect(studioCategory('go-ai-viral')).toBe('social');
    expect(studioCategory('social-publishing')).toBe('social');
    expect(studioCategory('video-outreach')).toBe('email_outreach');
    expect(studioCategory('personalization')).toBe('personalization');
  });

  it('falls back to video_production for unknown tabs', () => {
    expect(studioCategory('brand-studio')).toBe('video_production');
    expect(studioCategory('unknown-tab')).toBe('video_production');
  });
});

describe('studioEventKey', () => {
  it('builds a stable dedupe key', () => {
    expect(studioEventKey('video', 'req-123')).toBe('studio:video:req-123');
    expect(studioEventKey('image', 'req-9')).toBe('studio:image:req-9');
  });
});

describe('studioRequestId', () => {
  it('prefers requestId, then id, then url', () => {
    expect(studioRequestId({ requestId: 'r1', id: 'i1', url: 'u1' })).toBe('r1');
    expect(studioRequestId({ id: 'i1', url: 'u1' })).toBe('i1');
    expect(studioRequestId({ url: 'u1' })).toBe('u1');
    expect(studioRequestId({})).toBeNull();
    expect(studioRequestId(null)).toBeNull();
    expect(studioRequestId(undefined)).toBeNull();
  });
});

describe('emitStudioEvent', () => {
  it('forwards a normalized notification to emitNotification', async () => {
    const emitNotification = vi.fn().mockResolvedValue({ ok: true });
    await emitStudioEvent({
      emitNotification,
      tabId: 'video',
      type: 'generation_complete',
      title: 'Video Studio generation complete',
      summary: 'Your video result is ready',
      priority: 'normal',
      data: { url: 'https://example.com/out.mp4', requestId: 'req-1' },
    });
    expect(emitNotification).toHaveBeenCalledTimes(1);
    expect(emitNotification.mock.calls[0][0]).toMatchObject({
      type: 'generation_complete',
      category: 'video_production',
      title: 'Video Studio generation complete',
      summary: 'Your video result is ready',
      priority: 'normal',
      actionUrl: '/studio/video',
      resourceType: 'generation',
      resourceId: 'req-1',
      dedupe: 'studio:video:req-1',
    });
  });

  it('is a no-op when emitNotification is absent', () => {
    expect(() =>
      emitStudioEvent({ emitNotification: undefined, tabId: 'image', type: 'x', title: 't', summary: 's' }),
    ).not.toThrow();
  });
});
