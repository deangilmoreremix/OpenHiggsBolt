// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import AudioModelPicker, { AUDIO_TYPES, audioModelType } from './AudioModelPicker.jsx';
import { audioModels } from '../models.js';
import en from '../messages/en/audioStudio.json';

beforeAll(() => { if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {}; });
afterEach(cleanup);

const open = (props = {}) => {
  const onSelect = vi.fn();
  render(<AudioModelPicker models={audioModels} selectedId="suno-create-music" onSelect={onSelect} copy={en} {...props} />);
  return onSelect;
};
const rows = () => [...document.querySelectorAll('[data-model-id]')].map((el) => el.getAttribute('data-model-id'));

describe('AudioModelPicker', () => {
  it('files each non-speech model under its type, and the rest under speech', () => {
    const byType = {};
    for (const { id } of audioModels) (byType[audioModelType(id)] ||= []).push(id);
    expect(Object.keys(byType).sort()).toEqual([...AUDIO_TYPES].sort());
    expect(byType.music.sort()).toEqual(['lyria-2', 'lyria-3', 'lyria-3-pro', 'minimax-music-3.0', 'suno-create-music']);
    expect(byType.sfx.sort()).toEqual(['mmaudio-v2-text-to-audio', 'suno-generate-sounds']);
    expect(byType.clone.sort()).toEqual(['minimax-voice-clone', 'suno-voice-clone']);
    expect(byType.edit.sort()).toEqual([
      'suno-add-instrumental', 'suno-add-vocals', 'suno-convert-to-wav',
      'suno-extend-music', 'suno-generate-mashup', 'suno-remix-music',
    ]);
    expect(byType.speech).toHaveLength(11);
  });

  it('lists every model, and narrows by type tab', () => {
    open();
    expect(rows()).toHaveLength(audioModels.length);
    fireEvent.click(screen.getByRole('button', { name: en.picker.types.sfx }));
    expect(rows().sort()).toEqual(['mmaudio-v2-text-to-audio', 'suno-generate-sounds']);
  });

  it('searches by name and by provider', () => {
    open();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'elevenlabs' } });
    expect(rows()).toContain('elevenlabs-v4');
    expect(rows()).not.toContain('suno-create-music');
  });

  it('filters by provider from the sidebar', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'MiniMax' }));
    expect(rows().length).toBeGreaterThan(0);
    expect(rows().every((id) => id.startsWith('minimax'))).toBe(true);
  });

  it('marks the current model and reports a pick', () => {
    const onSelect = open();
    expect(document.querySelector('[data-model-id][aria-pressed="true"]').getAttribute('data-model-id')).toBe('suno-create-music');
    fireEvent.click(document.querySelector('[data-model-id="lyria-3"]'));
    expect(onSelect).toHaveBeenCalledWith('lyria-3');
  });

  it('scrolls to the current model when opened, not again while searching', () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
    open();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'suno' } });
    expect(scroll).toHaveBeenCalledTimes(1);
    scroll.mockRestore();
  });
});
