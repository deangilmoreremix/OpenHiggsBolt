'use client';

// Smartvid Downloader (OpenGrab): paste a link, analyze it, download the video, audio or a clip, follow real progress, and add
// the result to the asset library. Shown by SmartDownloader when the backend reports the downloader is enabled. Anything shown from a
// remote site (titles, channels) is rendered as text by React, never as HTML.
import { useCallback, useEffect, useRef, useState } from 'react';
import { VideoPageStep } from '@/components/VideoPageStep';
import {
  describeError, formatBytes, formatDuration, isActive, mediaDownload, parseTimestamp, watchJob,
} from './mediaDownloadClient.js';

const NOTICE_KEY = 'smartviddownloader.permission';
const QUALITY_HEIGHT = { '1080p': 1080, '720p': 720, '480p': 480 };
const QUALITIES = [['best', 'Best available'], ['1080p', '1080p'], ['720p', '720p'], ['480p', '480p']];
const STAGE_LABEL = {
  queued: 'Queued', starting: 'Starting', downloading: 'Downloading', processing: 'Processing',
  finalizing: 'Checking the file', fetching: 'Fetching the file', validating: 'Validating media',
  converting: 'Converting for editing', uploading: 'Saving', done: 'Completed', failed: 'Failed', cancelled: 'Cancelled',
};
const INPUT = 'w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white placeholder-muted focus:outline-none focus:border-primary';
const CARD = 'rounded-2xl border border-white/10 bg-card-bg p-4';
const BTN = 'px-4 py-2 rounded-xl text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed';
const PRIMARY = `${BTN} bg-primary text-black hover:bg-primary-hover`;
const GHOST = `${BTN} border border-white/15 text-white hover:bg-white/10`;

const httpsImage = (url) => (typeof url === 'string' && /^https:\/\//i.test(url) ? url : '');
const safeName = (s) => String(s || 'download').replace(/[^\w.\- ]+/g, '').trim().replace(/\s+/g, '_').slice(0, 80) || 'download';
const extFor = (type) => ({ 'video/mp4': '.mp4', 'audio/mpeg': '.mp3', 'audio/mp4': '.m4a', 'video/webm': '.webm' }[type] || '');

const defaultSave = async (file) => {
  const { saveUploadedFile } = await import('studio/src/lib/assetStore.js');
  const asset = await saveUploadedFile(file);
  if (!asset) throw new Error('library');
  return asset;
};

function Field({ label, hint, children }) {
  return (
    <label className="block text-xs text-secondary space-y-1">
      <span>{label}</span>
      {children}
      {hint ? <span className="block text-[11px] text-muted">{hint}</span> : null}
    </label>
  );
}

function JobRow({ job, onCancel, onRetry, onDelete, onLibrary, onDevice, onHostedUrl, onAction }) {
  const active = isActive(job.status);
  const label = job.status === 'failed' ? describeError(job.error) : STAGE_LABEL[job.stage] || STAGE_LABEL[job.status] || job.status;
  const pct = Math.max(0, Math.min(100, Math.round(job.percent || 0)));
  const opts = job.options || {};
  const clip = opts.clip_start != null ? ` · clip ${formatDuration(opts.clip_start)}–${formatDuration(opts.clip_end)}` : '';
  const detail = [job.status === 'done' ? formatBytes(job.size_bytes) : '', job.speed, job.eta ? `${job.eta} left` : ''].filter(Boolean).join(' · ');
  const tone = job.status === 'failed' ? 'text-red-400' : job.status === 'done' ? 'text-primary' : 'text-zinc-300';
  return (
    <li className={`${CARD} space-y-2`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-bold truncate text-white">{job.title || job.source_url}</div>
          <div className="text-xs text-secondary">{`${job.source_platform || ''} · ${job.kind}${clip}`}</div>
        </div>
        <span role="status" className={`text-xs font-bold ${tone}`}>{label}</span>
      </div>
      {active ? (
        <div className="h-2 rounded-full bg-white/10 overflow-hidden" role="progressbar" aria-label="Download progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
          <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
        </div>
      ) : null}
      {detail ? <div className="text-xs text-muted">{detail}</div> : null}
      <div className="flex flex-wrap gap-2">
        {active ? <button type="button" className={GHOST} onClick={() => onCancel(job)}>Cancel</button> : null}
        {job.status === 'done' ? <button type="button" className={PRIMARY} onClick={() => onLibrary(job)}>Add to Library</button> : null}
        {job.status === 'done' ? <button type="button" className={GHOST} onClick={() => onDevice(job)}>Save to device</button> : null}
        {job.status === 'done' && job.kind !== 'audio' && onAction && onHostedUrl ? [['view', 'Watch'], ['personalize', 'Personalize']].map(([action, label]) => (
          <button key={action} type="button" className={GHOST} onClick={() => onAction(action, job.title, () => onHostedUrl(job))}>{label}</button>
        )) : null}
        {/* The download link is private and expires, so a Video Page needs a copy in the Library first. Audio cannot go on a page. */}
        {job.status === 'done' && job.kind !== 'audio' && onHostedUrl ? (
          <VideoPageStep mediaUrl={`job:${job.id}`} mediaType="video" title={job.title || undefined} studio="smartdownloader"
            className={GHOST} resolveUrl={() => onHostedUrl(job)} />
        ) : null}
        {job.status === 'failed' || job.status === 'cancelled' ? <button type="button" className={GHOST} onClick={() => onRetry(job)}>Retry</button> : null}
        {!active ? <button type="button" className={GHOST} onClick={() => onDelete(job)}>Delete</button> : null}
      </div>
    </li>
  );
}

export default function MediaDownloader({ api = mediaDownload, saveToLibrary = defaultSave, notify = () => {}, onAction }) {
  const [tab, setTab] = useState('quick');
  const [url, setUrl] = useState('');
  const [info, setInfo] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [jobs, setJobs] = useState([]);
  const [permission, setPermission] = useState(() => {
    try { return globalThis.localStorage?.getItem(NOTICE_KEY) === '1'; } catch { return false; }
  });
  // form state lives here (not in the job list), so progress updates never reset what the user typed
  const [kind, setKind] = useState('video');
  const [quality, setQuality] = useState('best');
  const [clipStart, setClipStart] = useState('0:00');
  const [clipEnd, setClipEnd] = useState('1:00');
  const [clipQuality, setClipQuality] = useState('best');
  const [clipAudio, setClipAudio] = useState(false);

  const watchers = useRef(new Map());
  const aborter = useRef(new AbortController());

  const upsert = useCallback((job) => setJobs((cur) => (cur.some((j) => j.id === job.id) ? cur.map((j) => (j.id === job.id ? job : j)) : [job, ...cur])), []);

  const follow = useCallback((id) => {
    if (watchers.current.has(id)) return;
    const ctl = new AbortController();
    watchers.current.set(id, ctl);
    watchJob(id, upsert, { signal: ctl.signal, client: api })
      .catch((e) => { if (e?.name !== 'AbortError') setError(describeError(e.code)); })
      .finally(() => watchers.current.delete(id));
  }, [api, upsert]);

  // Recover downloads that are still running (or finished) after a refresh or reopening the tab.
  useEffect(() => {
    const ctl = aborter.current;
    const live = watchers.current;
    api.listJobs({ signal: ctl.signal }).then((list) => {
      setJobs(list);
      const running = list.filter((j) => isActive(j.status));
      running.forEach((j) => follow(j.id));
      if (running.length) setTab('history');
    }).catch((e) => { if (e?.name !== 'AbortError') setError(describeError(e.code)); });
    return () => { ctl.abort(); live.forEach((c) => c.abort()); live.clear(); };
  }, [api, follow]);

  const analyze = async () => {
    const link = url.trim();
    if (!link) { setError(describeError('url_required')); return; }
    setAnalyzing(true); setError(''); setInfo(null);
    try { setInfo(await api.analyze(link, { signal: aborter.current.signal })); } catch (e) { if (e?.name !== 'AbortError') setError(describeError(e.code)); }
    setAnalyzing(false);
  };

  const start = async (job) => {
    setBusy(true); setError('');
    try { const created = await api.createJob(job); upsert(created); follow(created.id); setTab('history'); } catch (e) { setError(describeError(e.code)); }
    setBusy(false);
  };

  const pasteLink = async () => {
    try { setUrl((await navigator.clipboard.readText()).trim()); } catch { notify('Paste with Ctrl+V or Cmd+V'); }
  };

  const copyToLibrary = async (job) => {
    const { url: signed } = await api.downloadUrl(job.id);
    const res = await fetch(signed);
    if (!res.ok) throw new Error('fetch');
    const blob = await res.blob();
    return saveToLibrary(new File([blob], `${safeName(job.title)}${extFor(blob.type)}`, { type: blob.type }));
  };
  /** Hosted link of the downloaded video, for a Video Page. Copies it to the Library once per job. */
  const libraryUrls = useRef({});
  const hostedUrlFor = async (job) => {
    if (!libraryUrls.current[job.id]) libraryUrls.current[job.id] = (await copyToLibrary(job))?.url;
    return libraryUrls.current[job.id];
  };
  const addToLibrary = async (job) => {
    try {
      await copyToLibrary(job);
      notify('Added to your Library');
    } catch (e) { notify(e?.code ? describeError(e.code) : 'Could not add it to the Library. Try again.'); }
  };
  const saveToDevice = async (job) => {
    try { const { url: signed } = await api.downloadUrl(job.id); window.open(signed, '_blank', 'noopener'); } catch (e) { notify(describeError(e.code)); }
  };
  const remove = async (job) => {
    try { await api.remove(job.id); setJobs((cur) => cur.filter((j) => j.id !== job.id)); } catch (e) { notify(describeError(e.code)); }
  };
  const cancel = async (job) => { try { upsert(await api.cancel(job.id)); } catch (e) { notify(describeError(e.code)); } };
  const retry = (job) => start({ url: job.source_url, quality: job.options?.quality || 'best', clip_start: job.options?.clip_start ?? undefined, clip_end: job.options?.clip_end ?? undefined });

  const maxClip = info?.limits?.max_duration_s || Infinity;
  const tallest = info?.heights?.[0] || Infinity;
  // A source longer than the limit cannot be downloaded whole, but a short clip of it can; live streams and playlists never.
  const blockedAlways = !info || info.is_playlist || info.is_live || !permission || busy;
  const canFull = !blockedAlways && !info.exceeds_limits;
  const dur = Math.floor(info?.duration || 0);
  const a = parseTimestamp(clipStart);
  const b = parseTimestamp(clipEnd);
  const rangeValid = a !== null && b !== null && b - a >= 1 && b <= dur + 1;
  const tooLong = rangeValid && b - a > maxClip;
  const canClip = !blockedAlways && rangeValid && !tooLong;

  const running = jobs.filter((j) => isActive(j.status));
  const jobRows = (list) => list.map((j) => (
    <JobRow key={j.id} job={j} onCancel={cancel} onRetry={retry} onDelete={remove} onLibrary={addToLibrary} onDevice={saveToDevice} onAction={onAction} onHostedUrl={hostedUrlFor} />
  ));
  const hasRunning = running.length > 0;

  const qualityOptions = (value, onChange, label, disabled) => (
    <select className={INPUT} aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      {QUALITIES.map(([v, t]) => {
        const tooHigh = QUALITY_HEIGHT[v] && QUALITY_HEIGHT[v] > tallest + 1;
        return <option key={v} value={v} disabled={!!tooHigh}>{tooHigh ? `${t} (not offered)` : t}</option>;
      })}
    </select>
  );

  const permissionBox = (
    <label className="flex items-start gap-2 text-xs text-secondary">
      <input type="checkbox" name="permission" className="mt-0.5" checked={permission}
        onChange={(e) => {
          setPermission(e.target.checked);
          try { globalThis.localStorage?.setItem(NOTICE_KEY, e.target.checked ? '1' : '0'); } catch { /* storage can be blocked */ }
        }} />
      <span>I have permission to download and reuse this content. Downloads from private, paid or protected sources will not work.</span>
    </label>
  );

  const infoCard = analyzing ? <div className={`${CARD} animate-pulse h-24`} aria-busy="true" /> : info ? (
    <div className={`${CARD} flex gap-4`}>
      {httpsImage(info.thumbnail) ? <img src={httpsImage(info.thumbnail)} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-32 h-20 object-cover rounded-xl bg-black/40 shrink-0" /> : null}
      <div className="min-w-0 space-y-1">
        <div className="font-bold truncate text-white">{info.title || 'Untitled'}</div>
        <div className="text-xs text-secondary">
          {[info.platform, info.channel, formatDuration(info.duration), info.heights?.length ? `up to ${info.heights[0]}p` : '', formatBytes(info.filesize_approx)].filter(Boolean).join(' · ')}
        </div>
        {info.is_playlist ? <div className="text-xs text-amber-400">{describeError('playlist_requires_selection')}</div> : null}
        {info.is_live ? <div className="text-xs text-amber-400">{describeError('live_not_supported')}</div> : null}
        {!info.is_live && info.exceeds_limits ? <div className="text-xs text-amber-400">{`${describeError('duration_limit')} Use the Clip tab.`}</div> : null}
      </div>
    </div>
  ) : null;

  const urlInput = (
    <div className="flex flex-col sm:flex-row gap-2">
      <input type="url" className={INPUT} placeholder="Paste a video or audio link" aria-label="Media link" autoComplete="off" value={url}
        onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') analyze(); }} />
      <button type="button" className={GHOST} title="Paste the link from your clipboard" onClick={pasteLink}>Paste</button>
      <button type="button" className={PRIMARY} disabled={analyzing} onClick={analyze}>{analyzing ? 'Analyzing…' : 'Analyze'}</button>
    </div>
  );

  const tabs = [['quick', 'Quick Download'], ['clip', 'Clip'], ['history', `History${hasRunning ? ' •' : ''}`]];

  return (
    <div className="h-full min-h-0 overflow-y-auto bg-app-bg p-4 md:p-6 text-white">
      <div className="max-w-3xl mx-auto space-y-4">
        <div role="tablist" aria-label="Downloader sections" className="flex gap-2 flex-wrap">
          {tabs.map(([id, text]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
              className={`${BTN} ${tab === id ? 'bg-white/15 text-white' : 'text-secondary hover:text-white'}`}>{text}</button>
          ))}
        </div>
        {error ? <div role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 text-red-300 text-sm px-3 py-2">{error}</div> : null}

        {/* downloads in progress stay visible on every tab, so closing and reopening the page never hides one */}
        {tab !== 'history' && hasRunning ? <ul className="space-y-3">{jobRows(running)}</ul> : null}

        {tab === 'quick' ? (
          <div className="space-y-3">
            {urlInput}
            {infoCard}
            {info ? (
              <div className={`${CARD} space-y-3`}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="Type">
                    <select className={INPUT} aria-label="Download type" value={kind} onChange={(e) => setKind(e.target.value)}>
                      <option value="video">Video (MP4)</option>
                      <option value="audio">Audio only (MP3)</option>
                    </select>
                  </Field>
                  <Field label="Quality">{qualityOptions(quality, setQuality, 'Quality', kind === 'audio')}</Field>
                </div>
                {permissionBox}
                <button type="button" className={PRIMARY} disabled={!canFull}
                  onClick={() => start({ url: url.trim(), quality: kind === 'audio' ? 'audio' : quality })}>{busy ? 'Starting…' : 'Download'}</button>
              </div>
            ) : null}
          </div>
        ) : null}

        {tab === 'clip' ? (
          <div className="space-y-3">
            {urlInput}
            {infoCard}
            {info ? (
              <div className={`${CARD} space-y-3`}>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Start" hint="m:ss or h:mm:ss"><input className={INPUT} aria-label="Clip start" inputMode="numeric" value={clipStart} onChange={(e) => setClipStart(e.target.value)} /></Field>
                  <Field label="End"><input className={INPUT} aria-label="Clip end" inputMode="numeric" value={clipEnd} onChange={(e) => setClipEnd(e.target.value)} /></Field>
                </div>
                <input type="range" min={0} max={dur} value={a ?? 0} aria-label="Clip start slider" className="w-full accent-primary" onChange={(e) => setClipStart(formatDuration(+e.target.value))} />
                <input type="range" min={0} max={dur} value={b ?? 0} aria-label="Clip end slider" className="w-full accent-primary" onChange={(e) => setClipEnd(formatDuration(+e.target.value))} />
                <div className="text-xs text-secondary" aria-live="polite">
                  {tooLong ? `A clip can be at most ${formatDuration(maxClip)} long.`
                    : rangeValid ? `Clip length ${formatDuration(b - a)}` : 'Enter a start and an end at least 1 second apart, within the video.'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <Field label="Quality">{qualityOptions(clipQuality, setClipQuality, 'Clip quality', clipAudio)}</Field>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="clipAudio" checked={clipAudio} onChange={(e) => setClipAudio(e.target.checked)} />
                    <span>Audio only (MP3)</span>
                  </label>
                </div>
                <p className="text-[11px] text-muted">Audio clips can run a few seconds longer than the range, because audio is cut at segment boundaries.</p>
                {permissionBox}
                <button type="button" className={PRIMARY} disabled={!canClip}
                  onClick={() => start({ url: url.trim(), quality: clipAudio ? 'audio' : clipQuality, clip_start: a, clip_end: b })}>Download clip</button>
              </div>
            ) : <p className="text-sm text-secondary">Analyze a link first, then choose the part you want.</p>}
          </div>
        ) : null}

        {tab === 'history' ? (
          jobs.length ? <ul className="space-y-3">{jobRows(jobs)}</ul> : <p className="text-sm text-secondary">Your downloads will appear here.</p>
        ) : null}
      </div>
    </div>
  );
}
