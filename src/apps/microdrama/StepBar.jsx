'use client';

// Ported from aid-studio (https://github.com/shijue-aid/aid-studio), components/create (create-flow-shell step pills and chevron connectors).
// MIT License, Copyright (c) 2026 光子讯息(杭州)科技有限公司. See THIRD_PARTY_NOTICES.md.
// Changes: no icon artwork; a tick marks a finished step; nothing is locked.

import React from 'react';
import './storyboard.css';

export default function StepBar({ steps, step, done, onStep }) {
  const at = steps.indexOf(step);
  return (
    <nav className="md-storyboard md-stepbar" aria-label="Steps">
      {steps.map((name, i) => (
        <React.Fragment key={name}>
          {i > 0 && (
            <span className={`flow-step-connector--h ${i - 1 === at ? 'flow-step-connector--next' : i <= at ? 'flow-step-connector--done' : 'flow-step-connector--idle'}`} aria-hidden="true">
              <span className="flow-step-connector__march"><span className="march-chevron c1" /><span className="march-chevron c2" /><span className="march-chevron c3" /></span>
            </span>
          )}
          <span className="flow-step-pill-wrap">
            <button type="button" aria-current={name === step ? 'step' : undefined} data-done={done[name] || undefined} onClick={() => onStep(name)}
              className={`flow-step-pill flow-step-pill--strip${name === step ? ' flow-step-pill--active' : ''}${done[name] ? ' flow-step-pill--completed' : ''}`}
              data-help-text={done[name] ? `${name}: done.` : `Go to ${name}.`}>
              {done[name] && <span className="flow-step-pill__check" aria-hidden="true">✓</span>}
              <span className="flow-step-pill__title">{name}</span>
            </button>
          </span>
        </React.Fragment>
      ))}
    </nav>
  );
}
