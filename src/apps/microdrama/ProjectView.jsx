'use client';

// A step-by-step project: Settings, Script, Assets, Storyboard, Video, Voice, Export.
import React, { useState } from 'react';
import StepBar from './StepBar.jsx';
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

const NAMES = STEPS.map(([name]) => name);

/** Which steps have all their output. */
function finished({ scenes, assets, shots, export: out }) {
  const all = (list, field) => list.length > 0 && list.every((x) => x[field]);
  const spoken = shots.filter((s) => s.dialogue);
  return {
    Settings: true, Script: scenes.length > 0, Assets: all(assets, 'image_url'), Storyboard: all(shots, 'frame_url'),
    Video: all(shots, 'video_url'), Voice: all(spoken, 'voice_url'), Export: !!out.video_url,
  };
}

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
        {step !== NAMES.at(-1) && (
          <span className="ml-auto">
            <Button help="Opens the following step. Nothing is run or charged." onClick={() => setStep(NAMES[NAMES.indexOf(step) + 1])}>Next step</Button>
          </span>
        )}
      </div>
      <StepBar steps={NAMES} step={step} done={project ? finished(project) : {}} action={running ? task.action : null} onStep={setStep} />
      {error && <p className="text-xs text-red-300" role="alert">{error}</p>}
      {running && <p className="text-xs text-primary" role="status">{task.message || 'Working…'}{task.total ? ` ${task.done}/${task.total}` : ''}</p>}
      {!running && task?.error && <p className="text-xs text-red-300 break-words" role="alert">{task.error}</p>}
      {project ? <Step studio={studio} goStep={setStep} /> : !error && <Empty>Loading project…</Empty>}
    </div>
  );
}
