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
const rows = () => screen.queryAllByRole('option').map((el) => el.getAttribute('data-model-id'));

describe('AudioModelPicker', () => {
  it('gives every audio model exactly one type', () => {
    const missing = audioModels.filter((m) => !AUDIO_TYPES.includes(audioModelType(m.id))).map((m) => m.id);
    expect(missing).toEqual([]);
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
    expect(screen.getByRole('option', { selected: true }).getAttribute('data-model-id')).toBe('suno-create-music');
    fireEvent.click(document.querySelector('[data-model-id="lyria-3"]'));
    expect(onSelect).toHaveBeenCalledWith('lyria-3');
  });
});
