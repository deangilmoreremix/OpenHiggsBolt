'use client';

// SmartVideo GO: AI Micro Drama. Idea or script -> short drama. The pipeline is the unmodified
// https://github.com/Anil-matcha/Open-AI-Micro-Drama-Generator (apps/microdrama); this is its screen,
// built like the other studios (shared PromptComposer, gallery cards, empty-state hero).
import React, { useCallback, useEffect, useState } from 'react';
import toast, { Toaster } from 'react-hot-toast';
import {
  PromptComposer, PromptTextarea, PromptFooter, PromptControls, PromptAction, PromptPopover, PromptPopoverHeader,
  PromptMenuList, PromptMenuItem, PromptChevronIcon, PromptAspectRatioIcon, promptControlClassName, PROMPT_CONTROL_LABEL_CLASS,
} from 'studio/src/components/prompt/PromptComposer';
import { scopedPersistKey } from 'studio/src/persistKey.js';
import { ModelDropdown } from 'studio/src/components/VideoStudio.jsx';
import { DRAMA_DEFAULT_MODEL, DRAMA_RATIOS, dramaPickerEntries, dramaSpecs, fitLength, fitRatio } from 'studio/src/microdramaModels.js';
import { i2vModels } from 'studio/src/models.js';
import { videoModelPickerEntries, videoModelPickerEntryByVariantId } from 'studio/src/modelFamilies.js';
import { uploadFile } from 'studio/src/muapi.js';
import { fileError, isUploadUrl, MAX_UPLOADS, NAME_MAX, UPLOAD_TYPES, uploadPayload, uploadsError } from 'studio/src/microdramaUploads.js';

// Upstream's own choices (client/components/IdeaForm.js).
export const STYLES = [
  { id: 'Cinematic', label: 'Cinematic', description: 'Epic film quality' },
  { id: 'Realistic', label: 'Realistic', description: 'True-to-life' },
  { id: 'Anime', label: 'Anime', description: 'Japanese animation' },
  { id: 'Fantasy', label: 'Fantasy', description: 'Magical & fantastical' },
  { id: 'Documentary', label: 'Documentary', description: 'Journalistic style' },
];
export const IDEAS = ['A lone astronaut discovers an alien structure on Mars', 'A night-shift nurse finds a letter dated ten years from now', 'Two rival bakers share one oven'];
const SECTION_LABEL = 'text-[11px] font-semibold text-white/30 uppercase tracking-wider';
const FIELD = 'w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder-white/30 outline-none focus:border-primary/45';
// Hover help for each control.
const TIPS = {
  mode: ['Mode', 'Idea to Video writes the story for you. Script to Video starts from your own scene script.'],
  style: ['Visual style', 'The look used for the characters, frames and clips.'],
  ratio: ['Video shape', '16:9 for widescreen, 9:16 for phones, 1:1 for square.'],
  length: ['Clip length', 'How long each shot lasts. Longer clips are likely to cost more credits.'],
  model: ['Video model', 'Which model animates the frames. Only image-to-video models are listed; there is no fallback to another model.'],
  ideas: ['Ideas', 'Fills the prompt with an example story idea.'],
  advanced: ['Advanced', 'Shows clip length and extra requirements.'],
  prompt: ['Your story', 'Describe the story, or paste your scene script in Script to Video mode.'],
  title: ['Brief title', 'A short title or concept for your script. Optional.'],
  notes: ['Extra requirements', 'Mood, pacing, colours or character details. Optional.'],
  cast: ['Cast and pictures', 'Upload photos of up to 3 characters and up to 3 pictures (a product, place or object) to use in the drama.'],
  characters: ['Add character', 'Upload a photo of a person. It is used as their portrait. JPG, PNG or WebP, up to 10 MB.'],
  images: ['Add picture', 'Upload a product, place or object to show in shots that mention its name. JPG, PNG or WebP, up to 10 MB.'],
  name: ['Name', 'What the story calls them. Use this name in your idea or script.'],
  remove: ['Remove', 'Takes this upload out of the drama.'],
  idea: ['Example idea', 'Puts this idea in the prompt. Nothing is generated until you press Generate.'],
};
const tip = (key) => ({ 'data-help-name': TIPS[key][0], 'data-help-text': TIPS[key][1] });
const SPECS = dramaSpecs(i2vModels);
const MODEL_ENTRIES = dramaPickerEntries(i2vModels, videoModelPickerEntries, videoModelPickerEntryByVariantId);
const modelName = (id) => i2vModels.find((m) => m.id === id).name;
// Upstream's own steps and progress ranges (client/components/PipelineProgress.js).
const STAGES = [['Story', 5, 25], ['Characters', 20, 35], ['Storyboard', 30, 45], ['Portraits', 40, 55], ['Frames', 50, 75], ['Video', 65, 88], ['Done', 88, 100]];
export const MODES = [
  { id: 'idea2video', label: 'Idea to Video', description: 'Writes the story and scenes for you' },
  { id: 'script2video', label: 'Script to Video', description: 'Starts from your own scene script' },
];

const KINDS = [
  { id: 'characters', heading: 'Characters', add: 'Add character photo', label: 'Character', placeholder: 'Their name' },
  { id: 'images', heading: 'Product, place or object pictures', add: 'Add picture', label: 'Picture', placeholder: 'What it is, e.g. Red Mug' },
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

function load(apiKey) {
  try { return JSON.parse(localStorage.getItem(scopedPersistKey(STORE_KEY, apiKey)) || '[]'); } catch { return []; }
}

export default function MicroDramaStudio({ apiKey }) {
  const [jobs, setJobs] = useState([]);
  const [text, setText] = useState('');
  const [notes, setNotes] = useState('');
  const [mode, setMode] = useState(MODES[0].id);
  const [style, setStyle] = useState(STYLES[0].id);
  const [title, setTitle] = useState('');
  const [ratio, setRatio] = useState('16:9');
  const [seconds, setSeconds] = useState(5);
  const [model, setModel] = useState(DRAMA_DEFAULT_MODEL);
  const [advanced, setAdvanced] = useState(false);
  const [open, setOpen] = useState(null);
  const [starting, setStarting] = useState(false);
  const [brokenUrls, setBrokenUrls] = useState([]);
  // Uploads stay in memory only: MuAPI upload links are temporary.
  const [uploads, setUploads] = useState({ characters: [], images: [] });
  const [castOpen, setCastOpen] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const uploading = [...uploads.characters, ...uploads.images].some((u) => !u.url);
  const editUpload = (kind, key, data) => setUploads((all) => ({ ...all, [kind]: data ? all[kind].map((u) => (u.key === key ? { ...u, ...data } : u)) : all[kind].filter((u) => u.key !== key) }));
  const running = jobs.find((j) => j.status === 'running');
  const { aspects, durations } = SPECS[model];
  const ratios = DRAMA_RATIOS.filter((r) => aspects.includes(r)).map((id) => ({ id, label: id }));
  const lengths = durations.length
    ? durations.map((s) => ({ id: s, label: `${s}s clips` }))
    : [{ id: seconds, label: 'Model length', description: 'This model has one fixed clip length' }];

  const chooseModel = (entry) => {
    const id = entry.variantsByMode.i2v.model.id;
    setModel(id);
    setRatio((value) => fitRatio(SPECS[id].aspects, value));
    setSeconds((value) => fitLength(SPECS[id].durations, value));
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

  async function addFiles(kind, files) {
    setUploadError('');
    if (!apiKey) { setUploadError('Add your MuAPI key in Settings before uploading pictures.'); return; }
    for (const file of files.slice(0, MAX_UPLOADS - uploads[kind].length)) {
      const bad = fileError(file);
      if (bad) { setUploadError(bad); continue; }
      const key = `${Date.now()}-${Math.random()}`;
      setUploads((all) => ({ ...all, [kind]: [...all[kind], { key, name: '', url: '' }] }));
      try {
        const url = await uploadFile(apiKey, file);
        if (!isUploadUrl(url)) throw new Error('MuAPI did not accept the file. Try again.');
        editUpload(kind, key, { url });
      } catch (e) {
        editUpload(kind, key, null);
        setUploadError(`Could not upload ${file.name}: ${e.message}`);
      }
    }
  }

  async function generate() {
    const value = text.trim();
    const bad = uploadsError(uploads.characters, uploads.images);
    if (bad) { setCastOpen(true); setUploadError(bad); return; }
    setUploadError('');
    const names = [...uploads.characters, ...uploads.images].map((u) => u.name.trim());
    setStarting(true);
    try {
      const { job_id: id } = await call('jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(apiKey ? { 'x-api-key': apiKey } : {}) },
        body: JSON.stringify({ mode, style, user_requirement: notes.trim(), aspect_ratio: ratio, clip_seconds: durations.length ? seconds : null, video_model: model, characters: uploadPayload(uploads.characters), images: uploadPayload(uploads.images), idea: mode === 'idea2video' ? value : title.trim(), script: mode === 'script2video' ? value : '' }),
      });
      save((list) => [{ id, prompt: value, style, ratio, ...(names.length ? { cast: names.join(', ') } : {}), status: 'running', progress: 0 }, ...list]);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setStarting(false);
    }
  }

  const menu = (id, label, header, items, selected, onPick, icon = null) => (
    <div className="relative">
      <button type="button" id={`md-${id}-btn`} {...tip(id)} onClick={(e) => { e.stopPropagation(); setOpen(open === id ? null : id); }} className={promptControlClassName({ active: open === id })}>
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
      <div className="flex-1 w-full max-w-7xl mx-auto overflow-y-auto custom-scrollbar pb-40 lg:pb-32 px-2">
          {jobs.length === 0 ? (
            <div className="flex flex-col items-center justify-center w-full min-h-full pt-6 pb-72 sm:pb-52 lg:pb-32 animate-fade-in-up">
              <h1 className="text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-tight mb-4 text-center px-4 flex flex-col items-center">
                <span className="text-white font-black uppercase text-xl sm:text-3xl tracking-wide mb-1 opacity-90">Start creating with</span>
                <span className="text-[#22d3ee] font-black uppercase text-2xl sm:text-4xl sm:mt-1 tracking-tight">AI Micro Drama</span>
              </h1>
              <p className="text-white/40 text-xs sm:text-sm font-medium tracking-wide text-center max-w-lg leading-relaxed px-4">
                Type one idea. It writes the script, designs the storyboard, generates the frames and clips, and joins them into one short drama of up to 6 shots.
              </p>
              <div className="flex flex-wrap gap-2 justify-center mt-6 px-4">
                {IDEAS.map((idea) => (
                  <button key={idea} {...tip('idea')} type="button" className={promptControlClassName({ compact: true })} onClick={() => setText(idea)}>
                    <span className={PROMPT_CONTROL_LABEL_CLASS}>{idea}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <section className="pt-4">
              <h2 className={`${SECTION_LABEL} mb-4`}>Your dramas</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {jobs.map((job) => (
                <div key={job.id} className={CARD} data-result-card={job.id}>
                  {job.status === 'completed' && job.video_url && !brokenUrls.includes(job.video_url) ? (
                    <video src={job.video_url}                     onError={() => setBrokenUrls((urls) => (urls.includes(job.video_url) ? urls : [...urls, job.video_url]))} controls playsInline loop autoPlay={job === jobs[0]} muted preload="metadata" className={`w-full bg-black ${job.ratio === '9:16' ? 'aspect-[9/16] max-h-80 object-contain' : job.ratio === '1:1' ? 'aspect-square max-h-80 object-contain' : 'aspect-video'}`} />
                  ) : (
                    <div className="w-full aspect-video bg-white/[0.03] flex flex-col items-center justify-center gap-3 px-4 text-center" role="status">
                      {job.status === 'completed' ? (
                        <p className="text-xs text-red-300">This video could not be loaded. Reload the page to try again.</p>
                      ) : job.status === 'failed' ? (
                        <p className="text-xs text-red-300 break-words">{job.error || 'Generation failed'}</p>
                      ) : (
                        <>
                          <ol className="flex flex-wrap justify-center gap-x-2 gap-y-1">
                            {STAGES.map(([name, from, to]) => {
                              const p = job.progress || 0;
                              const state = p >= to ? 'done' : p >= from ? 'active' : 'pending';
                              return <li key={name} data-state={state} className={`text-[10px] ${state === 'done' ? 'text-primary' : state === 'active' ? 'text-white font-bold' : 'text-white/30'}`}>{state === 'done' ? '✓ ' : ''}{name}</li>;
                            })}
                          </ol>
                          <p className="text-xs text-white/60">{job.message || 'Starting…'} <span className="text-white/40">{job.progress || 0}%</span></p>
                          <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden"><div className="h-full bg-primary transition-all" style={{ width: `${job.progress || 2}%` }} /></div>
                        </>
                      )}
                    </div>
                  )}
                  {job.log?.length > 0 && (
                    <details className="px-3 py-2 border-t border-white/5 text-[11px] text-white/50" open={job.status === 'running'}>
                      <summary className="cursor-pointer">Pipeline log</summary>
                      <ul className="max-h-24 overflow-y-auto custom-scrollbar mt-1">{job.log.map((line, i) => <li key={i}>{line}</li>)}</ul>
                    </details>
                  )}
                  <div className="p-3 bg-black/80 border-t border-white/5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-white/70 text-xs line-clamp-3">{job.prompt}</p>
                      <p className="text-white/30 text-[10px] mt-1 truncate">{[job.style, job.ratio, job.cast, `Job ${job.id.slice(0, 8)}`].filter(Boolean).join(' · ')}</p>
                    </div>
                    {job.status === 'completed' && job.video_url && !brokenUrls.includes(job.video_url) && (
                      <div className="flex gap-3 shrink-0 text-xs text-primary">
                        <a href={job.video_url} target="_blank" rel="noopener noreferrer">Open</a>
                        <a href={job.video_url} download={`microdrama-${job.id}.mp4`}>Download</a>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
            </section>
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
          {castOpen && (
            <div id="md-cast-panel" className="flex flex-col gap-3 pt-3 border-t border-white/5 max-h-[40vh] overflow-y-auto custom-scrollbar">
              {KINDS.map((kind) => (
                <div key={kind.id} className="flex flex-col gap-2">
                  <h2 className={SECTION_LABEL}>{kind.heading} <span className="text-white/20">{uploads[kind.id].length}/{MAX_UPLOADS}</span></h2>
                  <div className="flex flex-wrap gap-2">
                    {uploads[kind.id].map((item, i) => (
                      <div key={item.key} className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 p-1.5">
                        {item.url
                          ? <img src={item.url} alt={item.name || `${kind.label} ${i + 1}`} className="w-10 h-10 rounded-lg object-cover" />
                          : <span role="status" className="w-10 h-10 rounded-lg bg-white/10 flex items-center justify-center text-[9px] text-white/50 animate-pulse">Upload</span>}
                        <input {...tip('name')} aria-label={`${kind.label} ${i + 1} name`} value={item.name} maxLength={NAME_MAX} placeholder={kind.placeholder}
                          onChange={(e) => { editUpload(kind.id, item.key, { name: e.target.value }); setUploadError(''); }}
                          className="w-36 sm:w-44 bg-transparent text-sm text-white placeholder-white/30 outline-none border-b border-white/10 focus:border-primary/45" />
                        <button type="button" {...tip('remove')} aria-label={`Remove ${item.name || `${kind.label.toLowerCase()} ${i + 1}`}`} onClick={() => editUpload(kind.id, item.key, null)} className="px-2 text-white/40 hover:text-white">×</button>
                      </div>
                    ))}
                    {uploads[kind.id].length < MAX_UPLOADS && (
                      <button type="button" {...tip(kind.id)} onClick={() => document.getElementById(`md-${kind.id}-file`).click()} className={promptControlClassName({ compact: true })}>
                        <span className={PROMPT_CONTROL_LABEL_CLASS}>+ {kind.add}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
              <p className="text-[11px] text-white/40">JPG, PNG or WebP, up to 10 MB. Only upload photos of yourself or of people who agreed to it.</p>
            </div>
          )}
          {uploadError && <p role="alert" className="text-xs text-red-300">{uploadError}</p>}
          {KINDS.map((kind) => (
            <input key={kind.id} id={`md-${kind.id}-file`} {...tip(kind.id)} type="file" accept={UPLOAD_TYPES.join(',')} multiple hidden aria-label={kind.add}
              onChange={(e) => { const files = [...e.target.files]; e.target.value = ''; addFiles(kind.id, files); }} />
          ))}
          {advanced && (
            <div id="md-advanced-panel" className="flex flex-col gap-3 pt-3 border-t border-white/5">
              <h2 className={SECTION_LABEL}>Clips and extra requirements</h2>
              <div className="flex flex-wrap gap-2">
                {menu('length', lengths.find((l) => l.id === seconds)?.label, 'Clip length', lengths, seconds, setSeconds)}
              </div>
              <input {...tip('notes')} aria-label="Extra requirements" value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} placeholder="Extra requirements (optional)" className={FIELD} />
            </div>
          )}
          <PromptFooter>
            <PromptControls>
              {menu('mode', MODES.find((m) => m.id === mode).label, 'Mode', MODES, mode, setMode)}
              {menu('style', style, 'Visual style', STYLES, style, setStyle)}
              <div className="relative">
                <button type="button" id="md-model-btn" {...tip('model')} aria-expanded={open === 'model'} onClick={(e) => { e.stopPropagation(); setOpen(open === 'model' ? null : 'model'); }} className={promptControlClassName({ active: open === 'model' })}>
                  <span className={PROMPT_CONTROL_LABEL_CLASS}>{modelName(model)}</span><PromptChevronIcon />
                </button>
                {open === 'model' && (
                  <PromptPopover onClick={(e) => e.stopPropagation()} solid className="w-[calc(100vw-2rem)] md:w-[480px] max-w-md md:max-w-none max-h-[70vh]">
                    <PromptPopoverHeader>Model</PromptPopoverHeader>
                    <ModelDropdown selectedModel={model} entries={MODEL_ENTRIES} onSelect={chooseModel} onClose={() => setOpen(null)} />
                  </PromptPopover>
                )}
              </div>
              {menu('ratio', ratio, 'Video shape', ratios, ratio, setRatio, <PromptAspectRatioIcon />)}
              {menu('ideas', 'Ideas', 'Ideas', IDEAS.map((id) => ({ id, label: id })), null, setText)}
              <button type="button" id="md-cast-btn" {...tip('cast')} aria-expanded={castOpen} onClick={() => setCastOpen(!castOpen)} className={promptControlClassName({ active: castOpen })}>
                <span className={PROMPT_CONTROL_LABEL_CLASS}>Cast &amp; pictures</span><PromptChevronIcon />
              </button>
              <button type="button" id="md-advanced-btn" {...tip('advanced')} aria-expanded={advanced} onClick={() => setAdvanced(!advanced)} className={promptControlClassName({ active: advanced })}>
                <span className={PROMPT_CONTROL_LABEL_CLASS}>Advanced</span><PromptChevronIcon />
              </button>
            </PromptControls>
            <PromptAction onClick={generate} disabled={starting || !!running || uploading || !text.trim()} data-help-text="Starts the whole drama, up to 6 shots. It uses credits from your MuAPI key; no cost estimate is shown.">
              {starting || running ? 'Working' : uploading ? 'Uploading' : <span>Generate</span>}
            </PromptAction>
          </PromptFooter>
        </div>
      </PromptComposer>
      <Toaster position="top-right" containerStyle={{ zIndex: 99999 }} />
    </div>
  );
}
