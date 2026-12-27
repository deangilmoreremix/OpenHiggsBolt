'use client';

// Ported from aid-studio (https://github.com/shijue-aid/aid-studio), the storyboard frame card of StoryboardScriptListView.tsx / CardView.tsx.
// MIT License, Copyright (c) 2026 光子讯息(杭州)科技有限公司. See THIRD_PARTY_NOTICES.md.

import React from 'react';
import { number2 } from './shared.js';

export function FrameCard({ view, shot, index }) {
  const { running, project } = view.studio;
  const name = `Shot ${index + 1} frame`;
  if (running && project.task.action === 'frames' && !shot.frame_url) {
    return (
      <div className="storyboard-block-card storyboard-image-loading">
        <div className="asset-visual-generating-block" role="status">
          <div className="asset-visual-generating-block__shimmer" aria-hidden="true" />
          <p className="asset-visual-generating-block__text">Generating frame…</p>
        </div>
      </div>
    );
  }
  if (!shot.frame_url) {
    return (
      <div className="storyboard-block-card">
        <div className="storyboard-block-text">No frame yet</div>
        <div className="storyboard-block-sub">Use “Make frame” to create it</div>
      </div>
    );
  }
  const preview = () => view.onPreview([{ name, image_url: shot.frame_url }]);
  return (
    <div className="storyboard-block-card has-image">
      <div className="storyboard-block-card-header"><span className="storyboard-block-image-title">Frame {number2(index)}</span></div>
      <div className="storyboard-block-image-wrap" onClick={preview}>
        <img src={shot.frame_url} alt={name} className="storyboard-block-thumb" />
      </div>
      <div className="scene-card-image-footer asset-action-footer">
        <button type="button" data-help-text="Shows the frame full size." onClick={preview}>Preview</button>
        <a href={shot.frame_url} download target="_blank" rel="noreferrer" data-help-text="Saves the frame image.">Download</a>
      </div>
    </div>
  );
}
