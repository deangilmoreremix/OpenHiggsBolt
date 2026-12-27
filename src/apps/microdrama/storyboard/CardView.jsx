'use client';

// Ported from aid-studio (https://github.com/shijue-aid/aid-studio), components/steps/storyboard-script/StoryboardScriptCardView.tsx.
// MIT License, Copyright (c) 2026 光子讯息(杭州)科技有限公司. See THIRD_PARTY_NOTICES.md.
// Changes: antd dropdown replaced by a plain menu, English, our shot fields.

import React, { useState } from 'react';
import { Failure, PaidButton } from '../parts.jsx';
import { FrameCard } from './FrameCard.jsx';
import { number2 } from './shared.js';

export default function CardView({ view }) {
  const { studio } = view;
  const [menu, setMenu] = useState(null);
  return (
    <div className="storyboard-cards">
      {studio.project.shots.map((shot, index) => (
        <div key={shot.id} className="storyboard-card">
          <div className="storyboard-card-header">
            <h3 className="storyboard-card-title"><span className="storyboard-card-title-text">Shot {number2(index)}</span></h3>
            <button type="button" className="storyboard-card-more" aria-label={`More actions for shot ${index + 1}`} aria-expanded={menu === shot.id}
              data-help-text="Edit, copy or delete this shot." onClick={() => setMenu(menu === shot.id ? null : shot.id)}>•••</button>
            {menu === shot.id && (
              <div className="md-menu" onClick={() => setMenu(null)}>
                <button type="button" disabled={studio.running} onClick={() => view.onEdit(shot)}>Edit script</button>
                <button type="button" disabled={studio.running} onClick={() => view.onCopy(index)}>Copy shot</button>
                <button type="button" disabled={studio.running} onClick={() => view.onRemove(shot)}>Delete shot</button>
                <button type="button" onClick={view.onGoVideo}>Video generation</button>
              </div>
            )}
          </div>
          <div className="storyboard-card-body">
            <div className="storyboard-block storyboard-block-small">
              <div className="storyboard-block-title">Storyboard frame:</div>
              <FrameCard view={view} shot={shot} index={index} />
            </div>
            <Failure item={shot} />
            <span className="md-paid"><PaidButton studio={studio} action="frames" ids={[shot.id]} label={shot.frame_url ? 'Redo frame' : 'Make frame'} /></span>
          </div>
        </div>
      ))}
    </div>
  );
}
