// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('../../video-pages/LandingPagePicker', () => ({ useLandingPagePicker: () => ({ open: vi.fn(), openMyPages: () => {} }) }));
import GenerationsPanel from '../GenerationsPanel';
import SmartFieldRenderer from '../SmartFieldRenderer';
import { normalizeSchema } from '../svStudio/schemaNormalizer';
import { INVALID_INPUT, hasInvalidInput, withoutInvalidInput } from '../svStudio/invalidInput';

afterEach(cleanup);

describe('structured list inputs', () => {
  const schema = {
    dialogue: { type: 'array', required: true, items: { type: 'object', properties: { text: { type: 'string' }, voice: { type: 'string' } } } },
    speakers: { type: 'array', items: { type: 'string' } },
  };

  it('gets an editable JSON control instead of an empty dropdown', () => {
    const { fields } = normalizeSchema(schema, {});
    expect(fields.find((f) => f.rawKey === 'dialogue').type).toBe('json');
    expect(fields.find((f) => f.rawKey === 'speakers').type).toBe('json');
  });

  it('passes a real array to onChange, and nothing while the JSON is invalid', () => {
    const { fields } = normalizeSchema(schema, {});
    const field = fields.find((f) => f.rawKey === 'dialogue');
    const onChange = vi.fn();
    render(<SmartFieldRenderer field={field} value={undefined} onChange={onChange} />);
    const box = screen.getByLabelText(field.label);
    fireEvent.change(box, { target: { value: '[{"text":"Hi","voice":"a"}]' } });
    expect(onChange).toHaveBeenLastCalledWith([{ text: 'Hi', voice: 'a' }]);
    fireEvent.change(box, { target: { value: '[{"text":' } });
    expect(onChange).toHaveBeenLastCalledWith(INVALID_INPUT);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    fireEvent.change(box, { target: { value: '{"text":"x"}' } });
    expect(onChange).toHaveBeenLastCalledWith(INVALID_INPUT);
    fireEvent.change(box, { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });
});

describe('several clips or tracks for one list input', () => {
  it.each([['video', 'video_urls'], ['audio', 'audios_list']])('adds each %s URL to the list', (_kind, key) => {
    const { fields } = normalizeSchema({ [key]: { type: 'array', items: { type: 'string' }, media: _kind } }, {});
    const field = fields[0];
    const onChange = vi.fn();
    const { rerender } = render(<SmartFieldRenderer field={field} value={['https://x.example/1']} onChange={onChange} />);
    fireEvent.click(screen.getByRole('tab', { name: 'URL' }));
    fireEvent.change(screen.getByPlaceholderText(/https:\/\/example.com/), { target: { value: 'https://x.example/2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add URL' }));
    expect(onChange).toHaveBeenLastCalledWith(['https://x.example/1', 'https://x.example/2']);
    rerender(<SmartFieldRenderer field={field} value={['https://x.example/1', 'https://x.example/2']} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: `Remove ${_kind} 1` }));
    expect(onChange).toHaveBeenLastCalledWith(['https://x.example/2']);
  });
});

describe('several results from one run', () => {
  const job = {
    id: 'j', modelId: 'm', modelName: 'Image Model', status: 'completed', input: { prompt: 'A dog' },
    output: 'https://cdn.example.com/1.png', outputs: ['https://cdn.example.com/1.png', 'https://cdn.example.com/2.png', 'https://cdn.example.com/3.png'],
    outputType: 'image', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z',
  };

  it('steps through every result and opens the one on screen', () => {
    const { container } = render(<GenerationsPanel jobs={[job]} />);
    const src = () => container.querySelector('.generation-card-preview img').getAttribute('src');
    expect(src()).toBe('https://cdn.example.com/1.png');
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next result' }));
    expect(src()).toBe('https://cdn.example.com/2.png');
    fireEvent.click(screen.getByRole('button', { name: 'Previous result' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous result' }));
    expect(src()).toBe('https://cdn.example.com/3.png');
    fireEvent.click(screen.getByRole('button', { name: 'View image' }));
    expect(screen.getByRole('dialog').querySelector('img').getAttribute('src')).toBe('https://cdn.example.com/3.png');
  });

  it('shows no stepper for a single result', () => {
    render(<GenerationsPanel jobs={[{ ...job, outputs: [job.output] }]} />);
    expect(screen.queryByRole('button', { name: 'Next result' })).toBeNull();
  });
});

describe('numeric steps', () => {
  it('keeps the step a model declares, such as sizes in multiples of 64', () => {
    const { fields } = normalizeSchema({
      width: { type: 'integer', min: 256, max: 2048, step: 64, default: 1024 },
      height: { type: 'integer', min: 256, max: 2048, multipleOf: 32 },
      count: { type: 'integer', min: 1, max: 4 },
    }, {});
    const by = (k) => fields.find((f) => f.rawKey === k);
    expect(by('width').step).toBe(64);
    expect(by('height').step).toBe(32);
    expect(by('count').step).toBe(1);
  });
});

describe('listed durations', () => {
  it('offers only the durations the model lists and sends a number', () => {
    const { fields } = normalizeSchema({ duration: { type: 'integer', enum: [5, 10] } }, {});
    const field = fields[0];
    expect(field.type).toBe('duration');
    const onChange = vi.fn();
    render(<SmartFieldRenderer field={field} value={undefined} onChange={onChange} />);
    const select = screen.getByLabelText(field.label);
    expect([...select.options].map((o) => o.value)).toEqual(['', '5', '10']);
    fireEvent.change(select, { target: { value: '10' } });
    expect(onChange).toHaveBeenLastCalledWith(10);
  });

  it('keeps the free number box when the model lists no durations', () => {
    const { fields } = normalizeSchema({ duration: { type: 'integer', min: 1, max: 60 } }, {});
    render(<SmartFieldRenderer field={fields[0]} value={5} onChange={vi.fn()} />);
    expect(screen.getByRole('spinbutton')).toBeInTheDocument();
  });
});

describe('results that differ from the model group', () => {
  const effectJob = {
    id: 'fx', modelId: 'image-effects', modelName: 'Image Effects', status: 'completed', input: { prompt: 'pop art' },
    output: 'https://cdn.example.com/fx.png', outputs: ['https://cdn.example.com/fx.png'],
    outputType: 'video', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z',
  };

  it('shows a picture from a video-grouped model as a picture, and files it under Images', () => {
    const { container } = render(<GenerationsPanel jobs={[effectJob]} />);
    expect(container.querySelector('.generation-card-preview img').getAttribute('src')).toBe('https://cdn.example.com/fx.png');
    expect(container.querySelector('.generation-card-preview video')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Images' }));
    expect(screen.getByText('Image Effects')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Video' }));
    expect(screen.queryByText('Image Effects')).toBeNull();
  });

  it('still trusts the model type when the URL has no file extension', () => {
    const { container } = render(<GenerationsPanel jobs={[{ ...effectJob, output: 'https://cdn.example.com/fx', outputs: ['https://cdn.example.com/fx'] }]} />);
    expect(container.querySelector('.generation-card-preview video')).not.toBeNull();
  });
});

describe('dropping files on the video and audio zones', () => {
  const drop = (zone, files) => fireEvent.drop(zone, { dataTransfer: { files } });

  it.each([
    ['video_url', 'video/mp4', 'Drop video or click to upload'],
    ['audio_url', 'audio/mpeg', 'Drop audio or click to upload'],
  ])('%s takes the dropped file and stops the drop at the field', (key, type, text) => {
    const original = URL.createObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:made');
    const { fields } = normalizeSchema({ [key]: { type: 'string' } }, {});
    const onChange = vi.fn();
    const outer = vi.fn();
    render(<div onDrop={outer}><SmartFieldRenderer field={fields[0]} value={undefined} onChange={onChange} /></div>);
    const zone = screen.getByText(text).closest('.smart-field-upload-zone');
    drop(zone, [new File(['x'], 'a.bin', { type: 'text/plain' })]);
    expect(onChange).not.toHaveBeenCalled();
    drop(zone, [new File(['x'], 'a.bin', { type })]);
    expect(onChange).toHaveBeenCalledWith('blob:made');
    expect(outer).not.toHaveBeenCalled();
    URL.createObjectURL = original;
  });
});

describe('unusable drafts and the seed range', () => {
  it('tells an unusable draft apart from a cleared one', () => {
    expect(hasInvalidInput({ a: INVALID_INPUT })).toBe(true);
    expect(hasInvalidInput({ a: undefined })).toBe(false);
    expect(withoutInvalidInput({ a: 1, b: INVALID_INPUT })).toEqual({ a: 1 });
  });

  it('randomizes inside the declared range, and inside signed 32-bit when none is declared', () => {
    const run = (schema) => {
      const onChange = vi.fn();
      const { fields } = normalizeSchema({ seed: schema }, {});
      const { unmount } = render(<SmartFieldRenderer field={fields[0]} value={undefined} onChange={onChange} />);
      for (let i = 0; i < 60; i += 1) fireEvent.click(screen.getByLabelText('Randomize seed'));
      unmount();
      return onChange.mock.calls.map((c) => c[0]);
    };
    for (const n of run({ type: 'integer', min: 10, max: 20 })) expect(n >= 10 && n <= 20).toBe(true);
    for (const n of run({ type: 'integer' })) expect(n >= 0 && n <= 2147483647).toBe(true);
  });
});

describe('removing a single audio or video input', () => {
  const fieldFor = (rawKey, schema) => normalizeSchema({ [rawKey]: schema }, {}).fields.find((f) => f.rawKey === rawKey);

  it('clears a single audio file back to nothing', () => {
    const field = fieldFor('audio_url', { type: 'string', media: 'audio' });
    const onChange = vi.fn();
    render(<SmartFieldRenderer field={field} value="https://cdn.example.com/a.mp3" onChange={onChange} />);
    fireEvent.click(screen.getByLabelText('Remove audio 1'));
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it('clears a single video file back to nothing', () => {
    const field = fieldFor('video_url', { type: 'string', media: 'video' });
    const onChange = vi.fn();
    render(<SmartFieldRenderer field={field} value="https://cdn.example.com/v.mp4" onChange={onChange} />);
    fireEvent.click(screen.getByLabelText('Remove video 1'));
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it('still removes one entry from a list of audio files', () => {
    const field = fieldFor('audio_urls', { type: 'array', items: { type: 'string' }, media: 'audio' });
    const onChange = vi.fn();
    render(<SmartFieldRenderer field={field} value={['https://cdn.example.com/a.mp3', 'https://cdn.example.com/b.mp3']} onChange={onChange} />);
    fireEvent.click(screen.getByLabelText('Remove audio 1'));
    expect(onChange).toHaveBeenCalledWith(['https://cdn.example.com/b.mp3']);
  });
});

describe('local files over the upload limit', () => {
  const fieldFor = (rawKey, schema) => normalizeSchema({ [rawKey]: schema }, {}).fields.find((f) => f.rawKey === rawKey);
  const fileOf = (name, type, bytes) => Object.defineProperty(new File(['x'], name, { type }), 'size', { value: bytes });
  const pick = (container, files) => fireEvent.change(container.querySelector('input[type="file"]'), { target: { files } });

  beforeEach(() => { URL.createObjectURL = vi.fn(() => 'blob:ok'); });

  it('says so for a video that is too big and keeps the field as it was', () => {
    const field = fieldFor('video_url', { type: 'string', media: 'video' });
    const onChange = vi.fn();
    const { container } = render(<SmartFieldRenderer field={field} value={undefined} onChange={onChange} />);
    pick(container, [fileOf('long.mp4', 'video/mp4', 60 * 1024 * 1024)]);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('long.mp4 is over 50 MB');
    expect(screen.getByRole('alert')).toHaveTextContent('Paste a link');
  });

  it('takes a video between 4.5 MB and 50 MB, which goes through storage when it is used', () => {
    const field = fieldFor('video_url', { type: 'string', media: 'video' });
    const onChange = vi.fn();
    const { container } = render(<SmartFieldRenderer field={field} value={undefined} onChange={onChange} />);
    pick(container, [fileOf('mid.mp4', 'video/mp4', 30 * 1024 * 1024)]);
    expect(onChange).toHaveBeenCalledWith('blob:ok');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('still takes a small video', () => {
    const field = fieldFor('video_url', { type: 'string', media: 'video' });
    const onChange = vi.fn();
    const { container } = render(<SmartFieldRenderer field={field} value={undefined} onChange={onChange} />);
    pick(container, [fileOf('short.mp4', 'video/mp4', 2 * 1024 * 1024)]);
    expect(onChange).toHaveBeenCalledWith('blob:ok');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps the small files from a mixed pick and names the big one', () => {
    const field = fieldFor('audio_urls', { type: 'array', items: { type: 'string' }, media: 'audio' });
    const onChange = vi.fn();
    const { container } = render(<SmartFieldRenderer field={field} value={[]} onChange={onChange} />);
    pick(container, [fileOf('a.mp3', 'audio/mpeg', 1024), fileOf('b.mp3', 'audio/mpeg', 12 * 1024 * 1024)]);
    expect(onChange).toHaveBeenCalledWith(['blob:ok']);
    expect(screen.getByRole('alert')).toHaveTextContent('b.mp3 is over 10 MB');
  });

  it('names each cap when several files are over, not just the first one\'s', () => {
    const field = fieldFor('reference_image', { type: 'array', items: { type: 'string' }, media: 'image' });
    const onChange = vi.fn();
    const { container } = render(<SmartFieldRenderer field={field} value={[]} onChange={onChange} />);
    pick(container, [fileOf('a.png', 'image/png', 12 * 1024 * 1024), fileOf('b.mp4', 'video/mp4', 70 * 1024 * 1024)]);
    expect(onChange).not.toHaveBeenCalled();
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('2 files are over');
    expect(alert).toHaveTextContent('50 MB for video');
    expect(alert).toHaveTextContent('10 MB for pictures and audio');
  });

  it('refuses an oversized file at the upload call too, before any request', async () => {
    const { MuapiClient } = await import('../svStudio/muapiClient');
    const fetchImpl = vi.fn();
    const client = new MuapiClient({ apiKey: 'k', fetchImpl });
    await expect(client.upload(fileOf('big.mp4', 'video/mp4', 60 * 1024 * 1024))).rejects.toMatchObject({ status: 413 });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
