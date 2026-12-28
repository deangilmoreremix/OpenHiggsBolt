'use client';

import React from 'react';
import { Card, Empty, Field, Select } from './parts.jsx';
import { LENGTHS, MODES, RATIOS, STYLES, VIDEO_MODELS } from './options.js';

export default function SettingsStep({ studio }) {
  const { project, running, save } = studio;
  const settings = project.settings;
  const set = (key) => (value) => save((p) => ({ settings: { ...p.settings, [key]: value } }));
  const field = (key, label, rows, maxLength) => <Field label={label} rows={rows} maxLength={maxLength} value={settings[key]} disabled={running} onSave={set(key)} />;
  const select = (key, label, options) => <Select label={label} options={options} value={settings[key]} disabled={running} onSave={set(key)} />;
  return (
    <Card>
      <Empty>Changes save when you leave a box. A change here clears the exported video.</Empty>
      {select('mode', 'Mode', MODES)}
      {settings.mode === 'script2video' ? field('script', 'Scene script', 8, 20000) : field('idea', 'Story idea', 3, 4000)}
      {field('title', 'Title', undefined, 200)}
      {select('style', 'Visual style', STYLES)}
      {select('aspect_ratio', 'Video shape', RATIOS)}
      <Select label="Clip length" options={LENGTHS} value={settings.clip_seconds} disabled={running} onSave={(v) => set('clip_seconds')(Number(v))} />
      {select('video_model', 'Video model', VIDEO_MODELS)}
      {field('notes', 'Extra requirements', 2, 2000)}
    </Card>
  );
}
