'use client';

// SmartVideo GO: MicroDrama Studio. Idea or script -> short drama. The pipeline is the unmodified
// https://github.com/Anil-matcha/Open-AI-Micro-Drama-Generator (apps/microdrama); this is its screen,
// built like the other studios (shared PromptComposer, gallery cards, empty-state hero).
import React, { useCallback, useEffect, useState } from 'react';
import toast, { Toaster } from 'react-hot-toast';
import {
  PromptComposer, PromptTextarea, PromptFooter, PromptControls, PromptAction, PromptPopover, PromptPopoverHeader,
  PromptMenuList, PromptMenuItem, PromptChevronIcon, PromptAspectRatioIcon, promptControlClassName, PROMPT_CONTROL_LABEL_CLASS,
} from 'studio/src/components/prompt/PromptComposer';
import { scopedPersistKey } from 'studio/src/persistKey.js';

// Upstream's own choices (client/components/IdeaForm.js).
export const STYLES = ['Cinematic', 'Realistic', 'Anime', 'Fantasy', 'Documentary'];
export const MODES = [
  { id: 'idea2video', label: 'Idea to Video', description: 'Writes the story and scenes for you' },
  { id: 'script2video', label: 'Script to Video', description: 'Starts from your own scene script' },
];

const STORE_KEY = 'microdrama_jobs_v1';
const POLL_MS = 3000;
const CARD = 'relative rounded-lg overflow-hidden border border-white/10 bg-[#0a0a0a] shadow-xl flex flex-col';

async function call(path, init) {
  const res = await fetch(`/api/microdrama/${path}`, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(typeof data.error === 'string' ? data.error : 'Request failed'), { status: res.status });
  return data;
}

function load() {
  try { return JSON.parse(localStorage.getItem(scopedPersistKey(STORE_KEY)) || '[]'); } catch { return []; }
}

export default function MicroDramaStudio({ apiKey }) {
  const [jobs, setJobs] = useState([]);
  const [text, setText] = useState('');
  const [notes, setNotes] = useState('');
  const [mode, setMode] = useState(MODES[0].id);
  const [style, setStyle] = useState(STYLES[0]);
  const [open, setOpen] = useState(null);
  const [starting, setStarting] = useState(false);
  const running = jobs.find((j) => j.status === 'running');

  useEffect(() => { setJobs(load()); }, []);
  const save = useCallback((update) => setJobs((prev) => {
    const next = update(prev).slice(0, 12);
    localStorage.setItem(scopedPersistKey(STORE_KEY), JSON.stringify(next));
    return next;
  }), []);
  const patch = useCallback((id, data) => save((list) => list.map((j) => (j.id === id ? { ...j, ...data } : j))), [save]);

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
        body: JSON.stringify({ mode, style, user_requirement: notes.trim(), idea: mode === 'idea2video' ? value : '', script: mode === 'script2video' ? value : '' }),
      });
      save((list) => [{ id, prompt: value, style, status: 'running', progress: 0 }, ...list]);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setStarting(false);
    }
  }

  const menu = (id, label, header, items, selected, onPick, icon = null) => (
    <div className="relative">
      <button type="button" id={`md-${id}-btn`} onClick={(e) => { e.stopPropagation(); setOpen(open === id ? null : id); }} className={promptControlClassName({ active: open === id })}>
        {icon}<span className={PROMPT_CONTROL_LABEL_CLASS}>{label}</span><PromptChevronIcon />
      </button>
      {open === id && (
        <PromptPopover onClick={(e) => e.stopPropagation()}>
          <PromptPopoverHeader>{header}</PromptPopoverHeader>
          <PromptMenuList>
            {items.map((item) => (
              <PromptMenuItem key={item.id} selected={item.id === selected} description={item.description}
                onClick={(e) => { e.stopPropagation(); onPick(item.id); setOpen(null); }}>{item.label}</PromptMenuItem>
            ))}
          </PromptMenuList>
        </PromptPopover>
      )}
    </div>
  );

  return (
    <div className="h-full w-full flex flex-col items-center bg-app-bg relative overflow-hidden" onClick={() => setOpen(null)}>
      <div className="w-full flex-1 overflow-y-auto custom-scrollbar px-4 pt-6 pb-48">
        <div className="max-w-7xl mx-auto">
          {jobs.length === 0 ? (
            <div className="flex flex-col items-center text-center pt-20 gap-3">
              <h1 className="text-3xl md:text-5xl font-black text-white tracking-tight">MicroDrama Studio</h1>
              <p className="text-white/50 text-sm max-w-xl">Type one idea. It writes the script, designs the storyboard, generates the frames and clips, and joins them into one short drama.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {jobs.map((job) => (
                <div key={job.id} className={CARD} data-result-card={job.id}>
                  {job.status === 'completed' && job.video_url ? (
                    <video src={job.video_url} controls playsInline preload="metadata" className="w-full aspect-video bg-black" />
                  ) : (
                    <div className="w-full aspect-video bg-white/[0.03] flex flex-col items-center justify-center gap-3 px-6 text-center" role="status">
                      {job.status === 'failed' ? (
                        <p className="text-xs text-red-300 break-words">{job.error || 'Generation failed'}</p>
                      ) : (
                        <>
                          <p className="text-xs text-white/60">{job.message || 'Starting…'}</p>
                          <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden"><div className="h-full bg-primary transition-all" style={{ width: `${job.progress || 2}%` }} /></div>
                        </>
                      )}
                    </div>
                  )}
                  <div className="p-3 bg-black/80 border-t border-white/5 flex items-start justify-between gap-3">
                    <p className="text-white/70 text-xs line-clamp-3">{job.prompt}</p>
                    {job.status === 'completed' && job.video_url && <a href={job.video_url} className="text-xs text-primary shrink-0">Download</a>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <PromptComposer>
        <div className="flex flex-col gap-3" onClick={(e) => e.stopPropagation()}>
          <PromptTextarea
            id="md-prompt-textarea" data-studio-prompt="" aria-label={mode === 'script2video' ? 'Scene script' : 'Story idea'}
            maxLength={mode === 'script2video' ? 20000 : 4000}
            placeholder={mode === 'script2video' ? 'Paste your scene script…' : 'e.g. A lone astronaut discovers an alien structure on Mars…'}
            value={text} onChange={(e) => setText(e.target.value)}
          />
          <input aria-label="Extra requirements" value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} placeholder="Extra requirements (optional)"
            className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder-white/30 outline-none focus:border-primary/45" />
          <PromptFooter>
            <PromptControls>
              {menu('mode', MODES.find((m) => m.id === mode).label, 'Mode', MODES, mode, setMode)}
              {menu('style', style, 'Visual style', STYLES.map((s) => ({ id: s, label: s })), style, setStyle)}
              <div className={`${promptControlClassName()} cursor-default`} title="The upstream pipeline renders 16:9">
                <PromptAspectRatioIcon /><span className={PROMPT_CONTROL_LABEL_CLASS}>16:9</span>
              </div>
            </PromptControls>
            <PromptAction onClick={generate} disabled={starting || !!running || !text.trim()} data-help-text="Starts the whole drama. It uses credits from your MuAPI key; no cost estimate is shown.">
              {starting || running ? 'Working' : <span>Generate</span>}
            </PromptAction>
          </PromptFooter>
        </div>
      </PromptComposer>
      <Toaster position="top-right" containerStyle={{ zIndex: 99999 }} />
    </div>
  );
}
