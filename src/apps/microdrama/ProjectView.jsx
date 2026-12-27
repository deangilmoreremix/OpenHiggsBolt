'use client';

// A step-by-step project: Settings, Script, Assets, Storyboard, Video, Voice, Export.
import React, { useState } from 'react';
import { promptControlClassName, PROMPT_CONTROL_LABEL_CLASS } from 'studio/src/components/prompt/PromptComposer';
import useProject from './useProject.js';
import { Button, Empty } from './parts.jsx';
import SettingsStep from './SettingsStep.jsx';
import ScriptStep from './ScriptStep.jsx';
import AssetsStep from './AssetsStep.jsx';
import StoryboardStep from './StoryboardStep.jsx';
import VideoStep from './VideoStep.jsx';
import VoiceStep from './VoiceStep.jsx';
import ExportStep from './ExportStep.jsx';

const STEPS = [['Settings', SettingsStep], ['Script', ScriptStep], ['Assets', AssetsStep], ['Storyboard', StoryboardStep],
  ['Video', VideoStep], ['Voice', VoiceStep], ['Export', ExportStep]];

export default function ProjectView({ id, apiKey, onClose }) {
  const studio = useProject(id, apiKey);
  const [step, setStep] = useState('Script');
  const { project, error, running } = studio;
  const Step = STEPS.find(([name]) => name === step)[1];
  const task = project?.task;
  return (
    <div className="flex-1 w-full max-w-7xl mx-auto overflow-y-auto custom-scrollbar p-3 pb-24 flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button help="Back to your dramas and projects. Work already started carries on." onClick={onClose}>Back</Button>
        <nav className="flex flex-wrap gap-2" aria-label="Steps">
          {STEPS.map(([name]) => (
            <button key={name} type="button" aria-current={name === step ? 'step' : undefined} onClick={() => setStep(name)} className={promptControlClassName({ compact: true, active: name === step })}>
              <span className={PROMPT_CONTROL_LABEL_CLASS}>{name}</span>
            </button>
          ))}
        </nav>
      </div>
      {error && <p className="text-xs text-red-300" role="alert">{error}</p>}
      {running && <p className="text-xs text-primary" role="status">{task.message || 'Working…'}{task.total ? ` ${task.done}/${task.total}` : ''}</p>}
      {!running && task?.error && <p className="text-xs text-red-300 break-words" role="alert">{task.error}</p>}
      {project ? <Step studio={studio} /> : !error && <Empty>Loading project…</Empty>}
    </div>
  );
}
