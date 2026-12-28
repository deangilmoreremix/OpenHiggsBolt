'use client';

// SmartVideo GO: AI Micro Drama. Idea or script -> short drama. The pipeline is the unmodified
// https://github.com/Anil-matcha/Open-AI-Micro-Drama-Generator (apps/microdrama); this is its screen,
// with a one-click path and a step-by-step project path (apps/microdrama/STUDIO_API.md),
// built like the other studios (shared PromptComposer, gallery cards, empty-state hero).
import React, { useCallback, useEffect, useState } from 'react';
import toast, { Toaster } from 'react-hot-toast';
import {
  PromptComposer, PromptTextarea, PromptFooter, PromptControls, PromptAction, PromptChevronIcon, PromptAspectRatioIcon,
  promptControlClassName, PROMPT_CONTROL_LABEL_CLASS,
} from 'studio/src/components/prompt/PromptComposer';
import { scopedPersistKey } from 'studio/src/persistKey.js';

import { call } from './api.js';
import { FIELD, IDEAS, LENGTHS, MODES, RATIOS, SECTION_LABEL, STYLES, VIDEO_MODELS, tip } from './options.js';
import History from './History.jsx';
import Menu from './Menu.jsx';
import ProjectList from './ProjectList.jsx';
import ProjectView from './ProjectView.jsx';

const STORE_KEY = 'microdrama_jobs_v1';
const POLL_MS = 3000;

function load(apiKey) {
  try { return JSON.parse(localStorage.getItem(scopedPersistKey(STORE_KEY, apiKey)) || '[]'); } catch { return []; }
}

export default function MicroDramaStudio({ apiKey, renderPersonalizeAction }) {
  const [jobs, setJobs] = useState([]);
  const [text, setText] = useState('');
  const [notes, setNotes] = useState('');
  const [mode, setMode] = useState(MODES[0].id);
  const [style, setStyle] = useState(STYLES[0].id);
  const [title, setTitle] = useState('');
  const [ratio, setRatio] = useState('16:9');
  const [seconds, setSeconds] = useState(5);
  const [model, setModel] = useState(VIDEO_MODELS[0].id);
  const [advanced, setAdvanced] = useState(false);
  const [open, setOpen] = useState(null);
  const [starting, setStarting] = useState(false);
  const [brokenUrls, setBrokenUrls] = useState([]);
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState(null);
  // False until the gateway answers /projects: an older gateway only makes one-click dramas.
  const [canStep, setCanStep] = useState(false);
  const running = jobs.find((j) => j.status === 'running');
  // Personalize and Video page use the newest finished drama; with none yet they ask for a file or open the picker.
  const latest = jobs.find((j) => j.status === 'completed' && j.video_url && !brokenUrls.includes(j.video_url));
  const personalizeOptions = {
    originStudio: 'microdrama',
    studioProjectId: latest?.id || 'new',
    title: 'Micro drama',
    media: { mediaType: 'video', url: latest?.video_url || null },
  };

  useEffect(() => {
    setJobs(load(apiKey));
    setBrokenUrls([]);
  }, [apiKey]);
  const save = useCallback((update) => setJobs((prev) => {
    const next = update(prev).slice(0, 12);
    localStorage.setItem(scopedPersistKey(STORE_KEY, apiKey), JSON.stringify(next));
    return next;
  }), [apiKey]);
  const patch = useCallback((id, data) => save((list) => list.map((j) => (j.id === id ? { ...j, ...data } : j))), [save]);
  const clearBroken = useCallback((url) => setBrokenUrls((urls) => urls.filter((u) => u !== url)), []);

  // Saved video links expire after 6 hours: ask for fresh ones when the user comes back.
  useEffect(() => {
    load(apiKey).filter((j) => j.status === 'completed').forEach(async ({ id, video_url }) => {
      try {
        const data = await call(`jobs/${id}`);
        patch(id, data);
        if (data.video_url) clearBroken(data.video_url);
      } catch (e) {
        if (e.status === 404) patch(id, { status: 'failed', error: 'This video is no longer on the server', video_url: null, log: [] });
        else patch(id, { status: 'failed', error: e.message || 'Failed to refresh video', video_url: null, log: [] });
      }
    });
  }, [patch, clearBroken]);

  useEffect(() => {
    if (!running) return undefined;
    let stopped = false;
    let timer;
    const poll = async () => {
      try {
        const data = await call(`jobs/${running.id}`);
        if (!stopped) patch(running.id, data);
      } catch (e) {
        // 404: the server no longer has the job. Anything else is retried on the next tick.
        if (!stopped && e.status === 404) patch(running.id, { status: 'failed', error: 'The server no longer has this job' });
      }
      if (!stopped) timer = setTimeout(poll, POLL_MS);
    };
    poll();
    return () => { stopped = true; clearTimeout(timer); };
  }, [running?.id, patch]);

  async function generate() {
    const value = text.trim();
    setStarting(true);
    try {
      const { job_id: id } = await call('jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(apiKey ? { 'x-api-key': apiKey } : {}) },
        body: JSON.stringify({ mode, style, user_requirement: notes.trim(), aspect_ratio: ratio, clip_seconds: seconds, video_model: model, idea: mode === 'idea2video' ? value : title.trim(), script: mode === 'script2video' ? value : '' }),
      });
      save((list) => [{ id, prompt: value, style, ratio, status: 'running', progress: 0 }, ...list]);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setStarting(false);
    }
  }

  const menu = (id, label, header, items, selected, onPick, icon = null) => (
    <Menu id={id} label={label} header={header} items={items} selected={selected} onPick={onPick} icon={icon} open={open} setOpen={setOpen} />
  );

  async function loadProjects() {
    try { setProjects((await call('projects')).projects || []); setCanStep(true); } catch { setProjects([]); setCanStep(false); }
  }
  useEffect(() => {
    setProjectId(null);
    loadProjects();
  }, [apiKey]);

  async function createProject() {
    const value = text.trim();
    setStarting(true);
    try {
      const settings = { mode, style, notes: notes.trim(), aspect_ratio: ratio, clip_seconds: seconds, video_model: model,
        title: title.trim(), idea: mode === 'idea2video' ? value : '', script: mode === 'script2video' ? value : '' };
      const project = await call('projects', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ settings }) });
      setProjectId(project.id);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setStarting(false);
    }
  }

  if (projectId) {
    return (
      <div className="h-full w-full flex flex-col bg-app-bg overflow-hidden">
        <ProjectView key={projectId} id={projectId} apiKey={apiKey} onClose={() => { setProjectId(null); loadProjects(); }} />
        <Toaster position="top-right" containerStyle={{ zIndex: 99999 }} />
      </div>
    );
  }

  return (
    <div className="h-full w-full flex flex-col items-center bg-app-bg relative overflow-hidden" onClick={() => setOpen(null)}>
      <div className="flex-1 w-full max-w-7xl mx-auto overflow-y-auto custom-scrollbar pb-40 lg:pb-32 px-2">
          {projects.length > 0 && <ProjectList projects={projects} onOpen={setProjectId} />}
          {jobs.length > 0 && <History jobs={jobs} brokenUrls={brokenUrls} setBrokenUrls={setBrokenUrls} />}
          {jobs.length === 0 && projects.length === 0 && (
            <div className="flex flex-col items-center justify-center w-full min-h-full pt-6 pb-72 sm:pb-52 lg:pb-32 animate-fade-in-up">
              <h1 className="text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-tight mb-4 text-center px-4 flex flex-col items-center">
                <span className="text-white font-black uppercase text-xl sm:text-3xl tracking-wide mb-1 opacity-90">Start creating with</span>
                <span className="text-[#22d3ee] font-black uppercase text-2xl sm:text-4xl sm:mt-1 tracking-tight">AI Micro Drama</span>
              </h1>
              <p className="text-white/40 text-xs sm:text-sm font-medium tracking-wide text-center max-w-lg leading-relaxed px-4">
                Type one idea. It writes the script, designs the storyboard, generates the frames and clips, and joins them into one short drama.
              </p>
              <div className="flex flex-wrap gap-2 justify-center mt-6 px-4">
                {IDEAS.map((idea) => (
                  <button key={idea} {...tip('idea')} type="button" className={promptControlClassName({ compact: true })} onClick={() => setText(idea)}>
                    <span className={PROMPT_CONTROL_LABEL_CLASS}>{idea}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
      </div>

      <PromptComposer>
        <div className="flex flex-col gap-3" onClick={(e) => e.stopPropagation()}>
          <PromptTextarea
            id="md-prompt-textarea" data-studio-prompt="" {...tip('prompt')} aria-label={mode === 'script2video' ? 'Scene script' : 'Story idea'}
            maxLength={mode === 'script2video' ? 20000 : 4000}
            placeholder={mode === 'script2video' ? 'Paste your scene script…' : 'e.g. A lone astronaut discovers an alien structure on Mars…'}
            value={text} onChange={(e) => setText(e.target.value)}
          />
          {mode === 'script2video' && (
            <input {...tip('title')} aria-label="Brief title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="Brief title or concept (optional)"
              className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder-white/30 outline-none focus:border-primary/45" />
          )}
          {advanced && (
            <div id="md-advanced-panel" className="flex flex-col gap-3 pt-3 border-t border-white/5">
              <h2 className={SECTION_LABEL}>Clips and extra requirements</h2>
              <div className="flex flex-wrap gap-2">
                {menu('length', `${seconds}s clips`, 'Clip length', LENGTHS, seconds, setSeconds)}
                {menu('model', VIDEO_MODELS.find((m) => m.id === model).label, 'Video model', VIDEO_MODELS, model, setModel)}
              </div>
              <input {...tip('notes')} aria-label="Extra requirements" value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} placeholder="Extra requirements (optional)" className={FIELD} />
            </div>
          )}
          <PromptFooter>
            <PromptControls>
              {menu('mode', MODES.find((m) => m.id === mode).label, 'Mode', MODES, mode, setMode)}
              {menu('style', style, 'Visual style', STYLES, style, setStyle)}
              {menu('ratio', ratio, 'Video shape', RATIOS, ratio, setRatio, <PromptAspectRatioIcon />)}
              {menu('ideas', 'Ideas', 'Ideas', IDEAS.map((id) => ({ id, label: id })), null, setText)}
              <button type="button" id="md-advanced-btn" {...tip('advanced')} aria-expanded={advanced} onClick={() => setAdvanced(!advanced)} className={promptControlClassName({ active: advanced })}>
                <span className={PROMPT_CONTROL_LABEL_CLASS}>Advanced</span><PromptChevronIcon />
              </button>
              {renderPersonalizeAction?.(personalizeOptions, { placement: 'toolbar' })}
            </PromptControls>
            <div className="flex items-center gap-2">
              {canStep && (
                <button type="button" id="md-steps-btn" {...tip('steps')} onClick={createProject} disabled={starting || !text.trim()} className={promptControlClassName({ className: 'disabled:opacity-40' })}>
                  <span className={PROMPT_CONTROL_LABEL_CLASS}>Step by step</span>
                </button>
              )}
              <PromptAction onClick={generate} disabled={starting || !!running || !text.trim()} data-help-text="Starts the whole drama. It uses credits from your MuAPI key; no cost estimate is shown.">
                {starting || running ? 'Working' : <span>Make my drama</span>}
              </PromptAction>
            </div>
          </PromptFooter>
        </div>
      </PromptComposer>
      <Toaster position="top-right" containerStyle={{ zIndex: 99999 }} />
    </div>
  );
}
