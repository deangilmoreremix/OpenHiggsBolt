// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import EditStudio from '@/packages/studio/src/components/edit/EditStudio';
import { EDIT_APPS, EDIT_TOOLS } from '@/packages/studio/src/editTools';

describe('EditStudio', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/studio/edit');
  });
  afterEach(() => cleanup());

  it('shows a thumbnail card for every tool', () => {
    render(<EditStudio apiKey="" />);
    for (const tool of [...EDIT_TOOLS, ...EDIT_APPS]) {
      expect(screen.getByRole('button', { name: `Open ${tool.name}` })).toBeDefined();
    }
  });

  it('opens a tool playground at its own URL and goes back to the gallery', () => {
    render(<EditStudio apiKey="" />);
    fireEvent.click(screen.getByRole('button', { name: 'Open Background Remover' }));
    expect(window.location.pathname).toBe('/studio/edit/background-remover');
    expect(screen.getByRole('heading', { name: 'Background Remover' })).toBeDefined();
    expect(screen.getByText('Upload image')).toBeDefined();
    expect(screen.queryByLabelText(/Prompt/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '← All tools' }));
    expect(window.location.pathname).toBe('/studio/edit');
    expect(screen.getByRole('button', { name: 'Open Face Swap' })).toBeDefined();
  });

  it('opens the tool named in the URL directly', () => {
    window.history.replaceState(null, '', '/studio/edit/ai-image-editor');
    render(<EditStudio apiKey="" />);
    expect(screen.getByRole('heading', { name: 'AI Image Editor' })).toBeDefined();
    expect(screen.getByLabelText('Model')).toBeDefined();
    expect(screen.getByLabelText(/Prompt/)).toBeDefined();
  });

  it('lets an app compose its prompt from a style', () => {
    window.history.replaceState(null, '', '/studio/edit/app-ai-stylist');
    render(<EditStudio apiKey="" />);
    expect(screen.getByRole('heading', { name: 'AI Stylist' })).toBeDefined();
    expect(screen.getByRole('radio', { name: 'Formal' })).toBeDefined();
  });

  it('filters the gallery by media type', () => {
    render(<EditStudio apiKey="" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Audio' }));
    expect(screen.getByRole('button', { name: 'Open AI Audio & Music' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Open Face Swap' })).toBeNull();
  });
});

describe('EditStudio tool playgrounds', () => {
  beforeEach(() => window.history.replaceState(null, '', '/studio/edit'));
  afterEach(() => cleanup());

  it('shows Personalize and Video page next to Generate in every tool and app', () => {
    const renderPersonalizeAction = (options, context) =>
      context?.placement === 'toolbar' ? (
        <button type="button" data-testid="personalize" data-has-media={Boolean(options.media.url)}>Personalize</button>
      ) : null;
    for (const tool of [...EDIT_TOOLS, ...EDIT_APPS]) {
      window.history.replaceState(null, '', `/studio/edit/${tool.slug}`);
      const { unmount } = render(<EditStudio apiKey="" renderPersonalizeAction={renderPersonalizeAction} />);
      expect(screen.getByTestId('personalize'), tool.slug).toBeDefined();
      const videoPage = document.querySelector('[data-video-page-step]');
      expect(videoPage, tool.slug).not.toBeNull();
      expect(videoPage.hasAttribute('disabled')).toBe(false);
      expect(videoPage.textContent).toContain('Video page');
      unmount();
    }
  });

  it('keeps the tool gallery free of Personalize and Video page buttons', () => {
    window.history.replaceState(null, '', '/studio/edit');
    render(<EditStudio apiKey="" renderPersonalizeAction={() => <span data-testid="personalize" />} />);
    expect(screen.queryByTestId('personalize')).toBeNull();
    expect(document.querySelector('[data-video-page-step]')).toBeNull();
  });
});

describe('EditStudio thumbnails', () => {
  afterEach(() => cleanup());

  it('shows the AI thumbnail once loaded and keeps the gradient if it fails', () => {
    window.history.replaceState(null, '', '/studio/edit');
    const { container } = render(<EditStudio apiKey="" />);
    const images = container.querySelectorAll('img[src^="/thumbnails/edit-tools/"]');
    expect(images.length).toBe(EDIT_TOOLS.length - 4);
    expect(container.querySelectorAll('img[src^="/thumbnails/muapi-apps/"]').length).toBe(EDIT_APPS.length);
    fireEvent.load(images[0]);
    expect(images[0].className).toContain('opacity-100');
    fireEvent.error(images[1]);
    expect(container.querySelectorAll('img[src^="/thumbnails/edit-tools/"]').length).toBe(EDIT_TOOLS.length - 5);
  });
});
